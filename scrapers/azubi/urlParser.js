import { AZUBI_BASE_URL } from './config.js';

// Azubi peut encoder le métier, le secteur et le lieu dans le chemin.
function isListing(path) {
  if (!path) return false;
  if (path === '/suche') return true;
  const base = path.replace(/\/(?:stadt|bundesland)\/[a-z0-9-]+$/, '');
  return base === ''
    || /^\/beruf\/[a-z0-9-]+\/ausbildungsplaetze$/.test(base)
    || /^\/duales-studium\/[a-z0-9-]+\/duale-studienplaetze$/.test(base)
    || /^\/(?:ausbildungsplatz|ausbildungsplaetze|duale-studienplaetze)$/.test(base)
    || /^\/(?:ausbildungsplaetze|duales-studium)-20\d{2}$/.test(base)
    || /^(?:\/(?:ausbildungsplatz|duale-studienplaetze))?\/bereich\/[a-z0-9-]+$/.test(base);
}

export function parseSearchUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('--url doit être une URL valide.');
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password
      || !['azubi.de', 'www.azubi.de'].includes(url.hostname)) {
    throw new Error('Utilisez un lien HTTPS de azubi.de.');
  }
  if (!isListing(url.pathname.replace(/\/$/, ''))) {
    throw new Error('Collez une liste d’offres Azubi, par exemple https://www.azubi.de/beruf/ausbildung-pflegefachfrau/ausbildungsplaetze');
  }

  // Conserver l’URL originale pour reconnaître les collectes lors de la reprise.
  return {
    sourceUrl: url.href,
    filters: {
      text: url.searchParams.get('text') || '',
      location: url.searchParams.get('location') || '',
    },
    refnr: null,
  };
}

export function buildSearchUrl(baseUrl, filters, page = 1) {
  const url = new URL(baseUrl);
  url.hostname = new URL(AZUBI_BASE_URL).hostname;
  url.pathname = url.pathname.replace(/\/$/, '');
  url.hash = '';
  if (url.pathname === '/suche') {
    for (const key of ['text', 'location']) {
      if (filters?.[key] && !url.searchParams.has(key)) url.searchParams.set(key, filters[key]);
    }
  }
  url.searchParams.set('page', String(page));
  return url.href;
}
