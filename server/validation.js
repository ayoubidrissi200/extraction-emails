import { getScraper } from '../scrapers/index.js';

export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

export function checkId(id) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    throw problem(400, 'Identifiant de collecte invalide.');
  }
  return id;
}

// Seules les options métier sont admises. Les chemins restent sous contrôle du serveur.
export async function validate({ site, url, options = {} } = {}) {
  let scraper, address;
  try {
    scraper = getScraper(site);
    address = new URL(url);
    if (address.protocol !== 'https:' || address.port || address.username || address.password) throw Error();
    const { parseSearchUrl } = await import('../scrapers/' + site + '/urlParser.js');
    parseSearchUrl(address.href);
  } catch (error) {
    throw problem(400, error.message && error.message !== 'Invalid URL'
      ? error.message.replace('--url', 'L’adresse') : 'Indiquez une URL HTTPS de recherche valide.');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw problem(400, 'Options invalides.');
  const allowed = ['max', 'delay', 'concurrency', 'requireEmail', ...scraper.options];
  const settings = { requireEmail: scraper.requireEmail };
  for (const [key, value] of Object.entries(options)) {
    if (!allowed.includes(key)) throw problem(400, 'Option inconnue pour ce site.');
    if (['max', 'delay', 'concurrency', 'pageSize'].includes(key)) {
      const ceiling = { delay: 60000, concurrency: 20, pageSize: 500, max: 1000000 }[key];
      if (!Number.isSafeInteger(value) || value < (key === 'delay' ? 0 : 1) || value > ceiling) {
        throw problem(400, 'Valeur invalide pour ' + key + '.');
      }
    } else if (key === 'variants') {
      if (!Array.isArray(value) || value.length > 30 || value.some((v) => typeof v !== 'string' || !v.trim())) {
        throw problem(400, 'Indiquez des variantes de recherche valides.');
      }
    } else if (['grouped', 'requireEmail'].includes(key)) {
      if (typeof value !== 'boolean') throw problem(400, 'Option booléenne attendue.');
    } else if (typeof value !== 'string' || value.length > 500 || /[\r\n]/.test(value)) {
      throw problem(400, 'Option de texte invalide.');
    }
    settings[key] = value;
  }
  return { source: site, url: address.href, settings };
}
