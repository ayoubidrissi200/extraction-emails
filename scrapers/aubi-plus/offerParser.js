import * as cheerio from 'cheerio';
import { extractContacts } from './contact.js';
import { readableText, repairMojibake } from '../../core/text.js';

const BASE_URL = 'https://www.aubi-plus.de';

export function parseOffer(searchItem = {}, detailHtml = '', fallbackRefnr = '') {
  const $ = cheerio.load(detailHtml);
  const refnr = parseRefnr(fallbackRefnr)
    || parseRefnr(searchItem.refnr)
    || extractRefnr(searchItem.url)
    || extractRefnr($('link[rel="canonical"]').attr('href'))
    || null;
  const rawUrl = searchItem.url || $('link[rel="canonical"]').attr('href');
  const url = rawUrl ? new URL(rawUrl, BASE_URL).toString()
    : (refnr ? `${BASE_URL}/ausbildung/${refnr}/` : null);
  const description = decodeHtml($('#stellenbeschreibung .user-input').first().html());
  const contacts = extractContacts(detailHtml, description);
  const posting = findJobPosting($);
  const location = findMainValue($, 'fa-location-dot');
  const address = extractPostAddress($);
  const offer = {
    refnr,
    url,
    date_debut: findMainValue($, 'fa-calendar-days') || searchItem.start || null,
    ville: extractCity(location) || extractCity(searchItem.location) || null,
    entreprise: findCompany($) || null,
    type_contrat: findMainValue($, 'fa-briefcase') || null,
    temps_travail: ['FULL_TIME', 'PART_TIME'].includes(posting.employmentType)
      ? posting.employmentType : null,
    salaire: extractSalary($),
    diplome_requis: findLabelValue($, 'Mindestabschluss'),
    metier: findLabelValue($, 'Beruf') || findLabelValue($, 'Studienrichtung') || searchItem.title || null,
    date_publication: posting.datePosted || null,
    date_modification: posting.dateModified || null,
    description,
    adresse: address || formatLocation(location),
    contact_nom: contacts.contactName,
    telephone: contacts.phone.length ? contacts.phone.join(' / ') : null,
    email: contacts.email,
    titre: searchItem.title || normalize($('h1').first().text()) || null,
  };

  const reference = findLabelValue($, 'Referenz-Nr');
  const nbPlaces = parseInteger(findLabelValue($, 'Freie Ausbildungsplätze')
    || findLabelValue($, 'Freie Studienplätze') || findLabelValue($, 'Praktikumsplätze'));
  const duree = findLabelValue($, 'Dauer');
  const dateLimite = findLabelValue($, 'Bewerbungsfrist');
  const applicationLink = $('a[title="Jetzt bewerben"]').first().attr('href');

  if (reference) offer.reference = reference;
  if (nbPlaces != null) offer.nb_places = nbPlaces;
  if (duree) offer.duree = duree;
  if (dateLimite) offer.date_limite = dateLimite;
  if (applicationLink) offer.lien_candidature = new URL(applicationLink, BASE_URL).toString();
  return offer;
}

function findJobPosting($) {
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    const text = $(script).text();
    if (!text.includes('JobPosting')) continue;
    try {
      // Certaines descriptions contiennent des retours à la ligne non échappés.
      const data = JSON.parse(text.replace(/[\r\n\t]/g, ' '));
      if (data['@type'] === 'JobPosting') return data;
    } catch {
      // Les champs HTML restent utilisables si les métadonnées sont invalides.
    }
  }
  return {};
}

function findMainValue($, iconClass) {
  const h1 = $('h1').first();
  const icon = h1.closest('.row').find(`i.${iconClass}`).first();
  return normalize(icon.parent().find('span').first().text()) || null;
}

function findCompany($) {
  const h1 = $('h1').first();
  return normalize(h1.closest('.row').find('h2').first().text()) || null;
}

function findLabelValue($, label) {
  let value = null;
  $('span').each((_, element) => {
    if (value || normalize($(element).text()) !== `${label}:`) return;
    const row = $(element).closest('.row');
    value = normalize(row.find('a').first().text())
      || normalize(row.find('.fw-bold').first().text())
      || normalize(row.find('.badge').first().text())
      || normalize(row.find('strong').first().text())
      || null;
  });
  return value;
}

function extractSalary($) {
  const heading = $('p').filter((_, element) =>
    normalize($(element).text()) === 'Ausbildungsvergütung').first();
  const values = heading.closest('.bg-white').find('strong')
    .map((_, element) => normalize($(element).text()))
    .get()
    .filter(Boolean);
  return values.length ? values.join(' / ') : null;
}

function extractPostAddress($) {
  const html = $('#postbewerbung').html() || '';
  const lines = html.split(/<br\s*\/?>/i)
    .map((line) => normalize(cheerio.load(line).root().text()))
    .filter(Boolean);
  const cityIndex = lines.findIndex((line) => /^\d{5}\s+/.test(line));
  if (cityIndex < 0) return null;
  const city = lines[cityIndex];
  const street = lines.slice(0, cityIndex).reverse()
    .find((line) => /\d/.test(line)) || null;
  return [street, city].filter(Boolean).join(', ');
}

function formatLocation(location) {
  const normalized = normalize(location);
  if (!normalized) return null;
  return normalized.replace(/^(\d{5})\s+/, '$1 ');
}

function extractCity(location) {
  const normalized = normalize(location);
  return normalized ? normalized.replace(/^\d{5}\s*/, '').trim() || null : null;
}

function parseRefnr(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  const match = String(value || '').match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function extractRefnr(value) {
  return value?.match(/-(\d+)\/?$/)?.[1]
    ? Number(value.match(/-(\d+)\/?$/)[1])
    : null;
}

function parseInteger(value) {
  const match = normalize(value).match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function decodeHtml(value) {
  if (typeof value !== 'string') return '';
  const decodedOnce = readableText(cheerio.load(value).root());
  return repairMojibake(readableText(cheerio.load(decodedOnce).root()));
}

function normalize(value) {
  return repairMojibake(value)?.replace(/\s+/g, ' ').trim() || '';
}
