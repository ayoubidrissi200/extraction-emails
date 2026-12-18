import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { normalizeOffer } from '../core/offer.js';
import { problem } from './validation.js';
import { offerKey } from '../scrapers/aubi-plus/search.js';

async function loadRows(manager, job) {
  const dir = manager.directory(job.id);
  if (job.state === 'completed') {
    return JSON.parse(await readFile(path.join(dir, 'results.json'), 'utf8'));
  }
  // Avant la fin, présenter une ligne par fiche enregistrée, sans développer les places.
  let text;
  try { text = await readFile(path.join(dir, 'events.jsonl'), 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const offers = new Map();
  for (const line of text.split('\n')) {
    if (!line) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.status !== 'success') continue;
    const offer = normalizeOffer(job.source, event.offer);
    const key = job.source === 'aubi-plus' ? offerKey(offer) : offer.refnr;
    offers.set(key, offer);
  }
  return [...offers.values()].filter((row) => !job.settings.requireEmail || row.email?.length);
}

const clean = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

// Une date connue au mois près correspond à tout le mois pour les filtres.
function dates(value) {
  const spans = [];
  for (const match of String(value).matchAll(/\b(?:(\d{4})-(\d{2})(?:-(\d{2}))?|(\d{1,2})\.(\d{1,2})\.(\d{4}))\b/g)) {
    const [, y, m, d, day, month, year] = match;
    const start = (y || year) + '-' + (m || month).padStart(2, '0');
    const exact = d || day;
    const from = start + '-' + (exact || '01').padStart(2, '0');
    spans.push([from, exact ? from : start + '-31']);
  }
  return spans;
}

export function filterRows(rows, query) {
  const { source, email, from, to, sort, order } = query;
  const q = clean(query.q);
  const city = clean(query.city);
  if (from && to && from > to) throw problem(400, 'La période sélectionnée est invalide.');
  const filtered = rows.filter((row) => {
    if (source && row.source !== source) return false;
    if (email === 'yes' && !row.email?.length) return false;
    if (email === 'no' && row.email?.length) return false;
    if (city && !clean(row.ville).includes(city)) return false;
    if (q && !clean([row.metier, row.titre, row.refnr, row.entreprise, row.ville,
      row.contact_nom, row.email, row.telephone].join(' ')).includes(q)) return false;
    if ((from || to) && !dates(row.date_debut).some(([a, b]) => (!from || b >= from) && (!to || a <= to))) return false;
    return true;
  });
  if (['metier', 'entreprise', 'source', 'ville', 'date_debut', 'email'].includes(sort)) {
    const value = (row) => sort === 'date_debut' ? dates(row.date_debut)[0]?.[0] : row[sort];
    filtered.sort((a, b) => {
      const x = value(a), y = value(b);
      if (!x || !y) return Number(!x) - Number(!y);
      return collator.compare(x, y) * (order === 'desc' ? -1 : 1);
    });
  }
  return filtered;
}

export async function results(manager, query, id) {
  const jobs = id ? [await manager.get(id)] : await manager.list();
  const rows = [];
  const unavailable = [];
  for (const job of jobs) {
    if (query.source && job.source !== query.source) continue;
    try {
      const current = await loadRows(manager, job);
      for (const row of current) rows.push(row);
    } catch {
      if (id) throw problem(409, 'Résultats de cette collecte indisponibles.');
      unavailable.push(job.id);
    }
  }
  return { rows: filterRows(rows, query), unavailable };
}
