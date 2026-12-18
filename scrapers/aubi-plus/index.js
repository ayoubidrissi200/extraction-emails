import { createRunner } from '../../core/runner.js';
import { fields, isComplete } from '../../core/offer.js';
import { parseSearchUrl } from './urlParser.js';
import { parseOffer } from './offerParser.js';
import { getConfig } from './config.js';
import { offerKey, searchAllPages } from './search.js';
import { searchVariants } from './variants.js';
import { fetchJobDetails } from './detail.js';

const required = [...fields, 'titre'];
export const source = 'aubi-plus';
export const run = createRunner({
  source, prefix: 'aubiplus_', parseSearchUrl, getConfig, parseOffer,
  defaults: { requireEmail: false, pageSize: 10 },
  key: offerKey,
  complete: (offer) => isComplete(offer, required),
  search: (args) => args.variants?.length ? searchVariants(args) : searchAllPages(args),
  fetchDetail: fetchJobDetails,
  project(card, offer, error) {
    // Une fiche indisponible reste visible et pourra être retentée à la reprise.
    const result = offer ?? { ...parseOffer(card), erreur_detail: error || 'Détail indisponible' };
    return card.recherches ? { ...result, recherches: card.recherches } : result;
  },
});
