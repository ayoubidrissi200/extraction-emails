export function parseSearchUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('--url doit être une URL valide.');
  }
  if (!['azubi.de', 'www.azubi.de'].includes(url.hostname.toLowerCase())) {
    throw new Error('L’URL doit provenir de azubi.de.');
  }
  if (url.pathname !== '/suche') {
    throw new Error('L’URL ne semble pas être une page de recherche azubi.de.');
  }

  const text = url.searchParams.get('text');
  if (!text) throw new Error('Le paramètre text est obligatoire.');
  const filters = {
    text,
    location: url.searchParams.get('location') || '',
  };

  return {
    sourceUrl: url.toString(),
    filters,
    refnr: null,
  };
}

export function buildSearchUrl(baseUrl, filters, page = 1) {
  const url = new URL(baseUrl);
  url.searchParams.set('text', filters.text);
  url.searchParams.set('location', filters.location || '');
  url.searchParams.set('page', String(page));
  return url.toString();
}
