import { createRunner } from '../../core/runner.js';
import { parseSearchUrl } from './urlParser.js';
import { parseOffer } from './offerParser.js';
import { getConfig } from './config.js';
import { searchAllPages } from './search.js';
import { fetchJobDetails } from './detail.js';
import { withServerAction } from './serverAction.js';
import { exportRows } from './export.js';

export const source = 'ausbildung-de';
export const run = createRunner({
  source, prefix: 'ausbildung_', parseSearchUrl, getConfig, parseOffer,
  search: (args) => searchAllPages({ ...args, api: withServerAction(args.api, args.config) }),
  fetchDetail: fetchJobDetails,
  project: (card, offer) => offer ? { ...offer, nombre_places: card.vacancies } : [],
  exportRows,
});
