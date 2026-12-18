export function parseSearchUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('--url doit être une URL valide.');
  }
  if (!['ausbildung.de', 'www.ausbildung.de'].includes(url.hostname.toLowerCase())) {
    throw new Error('L’URL doit provenir de ausbildung.de.');
  }
  if (!/^\/suche\/?$/.test(url.pathname)) {
    throw new Error('L’URL ne semble pas être une page de recherche ausbildung.de.');
  }

  const text = url.searchParams.get('search');
  if (!text) throw new Error('Le paramètre search est obligatoire.');
  const filters = {
    text,
  };

  return {
    sourceUrl: url.toString(),
    filters,
    refnr: null,
  };
}

export function buildSearchUrl(baseUrl, filters, page = 1) {
  const url = new URL(baseUrl);
  url.searchParams.set('search', filters.text);
  if (page > 1) {
    throw new Error('La pagination de ausbildung.de n’est pas confirmée.');
  }
  return url.toString();
}
