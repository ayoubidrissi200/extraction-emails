import { createRunner } from '../../core/runner.js';
import { reference } from '../../core/dedupe.js';
import { parseSearchUrl } from './urlParser.js';
import { parseOffer } from './offerParser.js';
import { getConfig } from './config.js';
import { searchAllPages } from './search.js';
import { fetchJobDetails } from './detail.js';

export const source = 'arbeitsagentur';
export const run = createRunner({
  source, prefix: '', parseSearchUrl, getConfig, parseOffer,
  search: searchAllPages, useCacheOrder: true,
  // La fiche indiquée par id est traitée avant la recherche et compte dans --max.
  fetchDetail: (api, card, config) => fetchJobDetails(api, reference(card), config.detailUrl),
});
