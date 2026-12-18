import { offerKey, searchAllPages } from './search.js';

export async function searchVariants({ variants, ...options }) {
  const { filters, checkpoint, logger, max } = options;
  const terms = [...new Set([filters.text, ...variants])];
  const saved = checkpoint.search;
  if (saved.terms && JSON.stringify(saved.terms) !== JSON.stringify(terms)) {
    throw new Error('Les variantes ne correspondent pas au checkpoint. Relancez sans --resume.');
  }
  const pages = saved.pages ?? [];
  const merged = new Map();
  for (const [index, text] of terms.entries()) {
    const query = await searchAllPages({
      ...options,
      max: undefined,
      filters: { ...filters, text },
      checkpoint: {
        search: pages[index] ?? {},
        async saveSearch(state) {
          pages[index] = state;
          await checkpoint.saveSearch({ terms, pages });
        },
      },
    });
    logger.info(`${text} : ${query.results.length} annonces retenues, ${query.total ?? '?'} places affichées`);
    for (const card of query.results) {
      const key = offerKey(card);
      if (!merged.has(key)) merged.set(key, { ...card, recherches: [] });
      else logger.duplicate?.(card);
      merged.get(key).recherches.push(text);
    }
  }
  // Les résultats se recoupent, on ne peut pas additionner les places affichées.
  return { results: [...merged.values()].slice(0, max), total: null };
}
