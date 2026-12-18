import { createRunner } from '../../core/runner.js';
import { parseSearchUrl } from './urlParser.js';
import { parseOffer } from './offerParser.js';
import { getConfig } from './config.js';
import { searchAllPages } from './search.js';
import { fetchJobDetails } from './detail.js';

export const source = 'azubi';
export const run = createRunner({
  source, prefix: 'azubi_', parseSearchUrl, getConfig, parseOffer,
  search: searchAllPages, fetchDetail: fetchJobDetails, useCacheOrder: true,
});
