export function parseSearchUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('--url doit être une URL valide.');
  }
  if (!['aubi-plus.de', 'www.aubi-plus.de'].includes(url.hostname.toLowerCase())) {
    throw new Error('L’URL doit provenir de aubi-plus.de.');
  }
  if (!/^\/suchmaschine\/suche\/?$/.test(url.pathname)) {
    throw new Error('L’URL ne semble pas être une page de recherche aubi-plus.de.');
  }

  const text = url.searchParams.get('mSuggest');
  if (!text) throw new Error('Le paramètre mSuggest est obligatoire.');
  const filters = {
    text,
    params: Object.fromEntries(url.searchParams),
  };

  return {
    sourceUrl: url.toString(),
    filters,
    refnr: null,
  };
}

export function buildSearchUrl(baseUrl, filters, page = 1, pageSize) {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(filters.params || {})) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('mSuggest', filters.text);
  if (pageSize) url.searchParams.set('anzahl', String(pageSize));
  url.searchParams.delete('seite');
  if (page > 1) url.searchParams.set('seite', String(page));
  return url.toString();
}
