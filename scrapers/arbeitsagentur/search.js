import { uniqueCards } from '../../core/dedupe.js';

export async function searchAllPages({ api, config, filters, size = config.pageSize, max, checkpoint, logger }) {
  const state = checkpoint.search;
  let results = [...state.results];
  let nextPage = state.nextPage || 1;
  let total = state.total;
  let complete = state.complete;

  if (max && results.length >= max) {
    complete = false;
    return { results: results.slice(0, max), total, complete, nextPage };
  }

  while (!complete && (!max || results.length < max)) {
    const url = buildSearchUrl(config.searchUrl, filters, nextPage, size);
    const response = await api.getJson(url);
    const pageResults = Array.isArray(response.ergebnisliste) ? response.ergebnisliste : [];
    results = uniqueCards([...results, ...pageResults], { onDuplicate: logger.duplicate });
    total = Number.isFinite(response.maxErgebnisse) ? response.maxErgebnisse : total;
    const reachedEnd = pageResults.length < size || (total !== undefined && results.length >= total);
    nextPage += 1;
    complete = reachedEnd;
    await checkpoint.saveSearch({ results, total, nextPage, complete });
    logger.progress(`Page ${nextPage - 1} : ${results.length}${total ? ` / ${total}` : ''} résultat(s)`);
    if (max && results.length >= max) break;
  }

  return { results: max ? results.slice(0, max) : results, total, complete, nextPage };
}

export function buildSearchUrl(baseUrl, filters, page, size) {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  url.searchParams.set('page', String(page));
  url.searchParams.set('size', String(size));
  return url.toString();
}
