const API_FILTERS = [
  'was', 'wo', 'umkreis', 'berufsfeld', 'arbeitgeber', 'veroeffentlichtseit',
  'zeitarbeit', 'befristung', 'arbeitszeit', 'pav', 'arbeitszeitmodell',
  'behinderung', 'aktion',
];

const SUCHBEREICH_TO_OFFER = new Map([
  ['ausbildung', '4'],
  ['duales-studium', '4'],
  ['arbeit', '1'],
  ['job', '1'],
  ['selbststaendigkeit', '2'],
  ['praktikum', '34'],
  ['trainee', '34'],
]);

export function parseSearchUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('--url doit être une URL valide.');
  }
  if (!['arbeitsagentur.de', 'www.arbeitsagentur.de'].includes(url.hostname.toLowerCase())) {
    throw new Error('L’URL doit provenir de arbeitsagentur.de.');
  }
  if (!url.pathname.includes('/jobsuche/')) {
    throw new Error('L’URL ne semble pas être une page de recherche Jobsuche.');
  }

  const filters = {};
  for (const key of API_FILTERS) {
    const value = url.searchParams.get(key);
    if (value !== null && value !== '') filters[key] = value;
  }

  const explicitOffer = url.searchParams.get('angebotsart');
  const searchArea = url.searchParams.get('suchbereich')?.toLowerCase().replaceAll('_', '-');
  if (explicitOffer) filters.angebotsart = explicitOffer;
  else if (searchArea && SUCHBEREICH_TO_OFFER.has(searchArea)) {
    filters.angebotsart = SUCHBEREICH_TO_OFFER.get(searchArea);
  }

  const publishedAlias = url.searchParams.get('veroeffentlicht-seit');
  if (!filters.veroeffentlichtseit && publishedAlias) filters.veroeffentlichtseit = publishedAlias;

  return {
    sourceUrl: url.toString(),
    filters,
    refnr: url.searchParams.get('id') || null,
  };
}
