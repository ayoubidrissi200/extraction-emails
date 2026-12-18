import { fields } from '../../core/offer.js';
import { problem } from '../validation.js';
import { xlsx } from './xlsx.js';

const mime = {
  json: 'application/json', csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function quote(value) {
  let text = String(value);
  // Neutraliser les formules dans les champs texte ouverts par un tableur.
  if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function exportRows(rows, format) {
  if (!Object.hasOwn(mime, format)) throw problem(400, 'Format attendu : JSON, CSV ou XLSX.');
  if (format === 'json') return { mime: mime.json, content: JSON.stringify(rows, null, 2) };
  const headers = new Set(['source', ...fields]);
  for (const row of rows) for (const key of Object.keys(row)) headers.add(key);
  const columns = [...headers];
  const values = rows.map((row) => columns.map((key) =>
    Array.isArray(row[key]) ? row[key].join(' / ') : row[key] ?? ''));
  const content = format === 'csv'
    ? '\uFEFF' + [columns, ...values].map((line) => line.map(quote).join(';')).join('\r\n')
    : xlsx(columns, values);
  return { mime: mime[format], content };
}
