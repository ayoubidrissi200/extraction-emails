import path from 'node:path';
import { loadEnvFile } from './config.js';
import { createHttpClient } from './httpClient.js';
import { createCheckpoint } from './storage/checkpoint.js';
import { openJob, fileStem } from './storage/paths.js';
import { writeJson } from './storage/jsonWriter.js';
import { createLogger } from './logger.js';
import { reference } from './dedupe.js';
import { isComplete, normalizeOffer, legacyOffer } from './offer.js';

function settings(defaults, options) {
  const result = {
    delay: 300, concurrency: 3, resume: false, requireEmail: true, ...defaults, ...options,
  };
  for (const [key, min] of Object.entries({ max: 1, delay: 0, concurrency: 1, pageSize: 1 })) {
    const value = result[key];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < min)) {
      throw new Error('Valeur incorrecte pour ' + key);
    }
  }
  if (result.concurrency > 20) throw new Error('La concurrence ne peut pas dépasser 20.');
  if (result.jobId || result.fromCheckpoint) result.resume = true;
  if (result.jobId && result.fromCheckpoint) throw new Error('Choisir une seule origine de reprise.');
  return result;
}

// Attendre la fin de toutes les écritures, même si un travailleur échoue.
async function processCards(cards, concurrency, visit, signal) {
  let index = 0;
  let stopped = false;
  const workers = Array.from({ length: Math.min(concurrency, cards.length) }, async () => {
    try {
      while (!stopped && index < cards.length) {
        signal?.throwIfAborted();
        await visit(cards[index++]);
      }
    } catch (error) {
      stopped = true;
      throw error;
    }
  });
  const settled = await Promise.allSettled(workers);
  const failed = settled.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}

// Les adaptateurs gèrent la pagination et les règles de sélection spécifiques.
// Les événements de progression et les résultats ont le même format pour tous.
export function createRunner(site) {
  return async function run({ url, options = {}, onProgress, signal }) {
    signal?.throwIfAborted();
    await loadEnvFile();
    const opts = settings(site.defaults, options);
    const { source, key = reference, complete = isComplete } = site;
    const search = site.parseSearchUrl(url);
    const config = { ...site.getConfig(opts), source, delayMs: opts.delay };
    const job = await openJob(source, search.sourceUrl, opts);
    const stats = {
      phase: 'search', page: 0, total: null, processed: 0, offers: 0, offersWithEmail: 0,
      uniqueEmails: 0, duplicates: 0, errors: 0,
    };
    const emails = new Set();
    const logger = createLogger(job, source, onProgress, stats);
    let checkpoint;
    try {
      checkpoint = await createCheckpoint(job.paths, search.sourceUrl, opts.resume, {
        source, key, fromCheckpoint: opts.fromCheckpoint,
      });
      const save = checkpoint.saveSearch.bind(checkpoint);
      checkpoint.saveSearch = async (state) => {
        await save(state);
        const current = state.pages?.at(-1) ?? state;
        stats.page = (current.nextPage ?? 1) - 1;
        stats.found = current.results?.length ?? 0;
        stats.reportedTotal = current.total ?? null;
        stats.totalVacancies = current.totalVacancies ?? null;
      };
      const api = createHttpClient(config, logger, signal);
      stats.page = Math.max(0, (checkpoint.search.nextPage ?? 1) - 1);
      await job.update('running', stats);
      logger.info('Collecte ' + job.id + ' — ' + source);
      const valid = (card) => complete(checkpoint.offers.get(key(card)));
      const count = (offer) => {
        stats.processed++;
        stats.offers++;
        if (offer.email?.length) stats.offersWithEmail++;
        for (const address of offer.email ?? []) emails.add(address);
        stats.uniqueEmails = emails.size;
      };

      async function visit(card) {
        const id = key(card);
        let offer;
        try {
          const detail = await site.fetchDetail(api, card, config);
          offer = site.parseOffer(card, detail, reference(card));
        } catch (error) {
          signal?.throwIfAborted();
          await checkpoint.recordFailure(id, error.message);
          stats.processed++;
          stats.errors++;
          logger.error('Échec du détail ' + id + ' : ' + error.message);
          return;
        }
        await checkpoint.recordSuccess(offer);
        count(offer);
        logger.progress('Détail récupéré : ' + id);
      }

      if (search.refnr && !valid({ refnr: search.refnr })) {
        await visit({ refnr: search.refnr });
      }
      const state = await site.search({
        api, baseUrl: search.sourceUrl, filters: search.filters, config,
        checkpoint, logger, max: opts.max, titleInclude: opts.titleInclude,
        pageSize: config.pageSize, variants: opts.variants, nextActionId: config.nextActionId,
      });
      signal?.throwIfAborted();
      const cards = state.results;
      const cached = () => [...checkpoint.offers.values()].filter((offer) => complete(offer));
      let pending = cards.filter((card) => !valid(card));
      const existing = site.useCacheOrder ? cached()
        : cards.filter(valid).map((card) => checkpoint.offers.get(key(card)));
      if (site.useCacheOrder && opts.max) {
        pending = pending.slice(0, Math.max(0, opts.max - existing.length));
      }
      Object.assign(stats, {
        phase: 'details', total: existing.length + pending.length, found: cards.length,
        reportedTotal: state.total ?? null, totalVacancies: state.totalVacancies ?? null,
        processed: 0, offers: 0, offersWithEmail: 0, errors: 0,
      });
      emails.clear();
      stats.uniqueEmails = 0;
      existing.forEach(count);
      logger.progress('Fiches à récupérer : ' + pending.length);
      await processCards(pending, opts.concurrency, visit, signal);
      signal?.throwIfAborted();

      const details = site.useCacheOrder ? cached() : cards.flatMap((card) => {
        const id = key(card);
        const offer = checkpoint.offers.get(id);
        if (site.project) return site.project(card, valid(card) ? offer : null, checkpoint.failures.get(id));
        return valid(card) ? [offer] : [];
      });
      if (site.useCacheOrder) stats.errors = checkpoint.failures.size;
      const selected = opts.requireEmail ? details.filter((offer) => offer.email.length) : details;
      const rows = site.exportRows ? site.exportRows(selected, opts, state, logger)
        : opts.max ? selected.slice(0, opts.max) : selected;
      const offers = rows.map((offer) => normalizeOffer(source, offer));
      stats.phase = 'export';
      stats.exported = offers.length;
      await writeJson(job.paths.json, offers);
      let legacyPath;
      if (opts.legacyExport || opts.outDir) {
        const { text, was, wo } = search.filters;
        const stem = fileStem(site.prefix, text || was || wo);
        const suffix = opts.grouped ? '_annonces' : opts.variants?.length ? '_elargi' : '';
        const dir = opts.outDir ? path.resolve(opts.outDir, job.id) : job.dir;
        legacyPath = path.join(dir, stem + suffix + '.json');
        await writeJson(legacyPath, offers.map(legacyOffer));
      }
      stats.phase = 'done';
      await job.update('completed', stats);
      logger.emit('done', 'Collecte terminée', {
        percentage: 100, json: job.paths.json, checkpoint: job.paths.checkpoint, legacyPath,
      });
      return offers;
    } catch (error) {
      const state = !signal?.aborted ? 'failed'
        : signal.reason?.name === 'PauseError' ? 'paused' : 'stopped';
      await job.update(state, stats, signal?.aborted ? undefined : error.message);
      logger.emit(state, signal?.reason?.message || error.message);
      throw error;
    } finally {
      try { await checkpoint?.close(); } finally { await job.close(); }
    }
  };
}
