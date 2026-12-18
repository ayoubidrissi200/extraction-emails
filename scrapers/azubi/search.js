import * as cheerio from 'cheerio';
import { uniqueCards } from '../../core/dedupe.js';
import { buildSearchUrl, parseSearchUrl } from './urlParser.js';

export async function searchAllPages({ api, baseUrl, filters, max, checkpoint, logger }) {
  const state = checkpoint.search;
  let searchUrl = state.searchUrl ? parseSearchUrl(state.searchUrl).sourceUrl : baseUrl;
  let results = [...state.results];
  let nextPage = state.nextPage || 1;
  let total = state.total;
  let complete = state.complete;

  if (max && results.length >= max) {
    complete = false;
    return { results: results.slice(0, max), total, complete, nextPage };
  }

  while (!complete && (!max || results.length < max)) {
    searchUrl = buildSearchUrl(searchUrl, filters, nextPage);
    const html = await api.getHtml(searchUrl, {
      // Une recherche peut rediriger vers une liste par secteur ou ville.
      // Garder ce chemin évite de revenir à la première page lors de la reprise.
      onRedirect(href) {
        searchUrl = parseSearchUrl(href).sourceUrl;
      },
    });
    const pageResults = extractSearchCards(html, searchUrl, logger.duplicate);
    results = uniqueCards([...results, ...pageResults], { onDuplicate: logger.duplicate });
    const nextUrl = extractNextUrl(html, searchUrl);
    const linkedPage = nextUrl?.searchParams.get('page');
    if (linkedPage && Number(linkedPage) <= nextPage) {
      throw new Error('Azubi renvoie vers une page déjà parcourue. La collecte peut être reprise.');
    }
    const reachedEnd = pageResults.length === 0 || !nextUrl;
    nextPage += 1;
    complete = reachedEnd;
    await checkpoint.saveSearch({ results, total, nextPage, complete, searchUrl });
    logger.progress(`Page ${nextPage - 1} : ${results.length}${total ? ` / ${total}` : ''} résultat(s)`);
    if (max && results.length >= max) break;
  }

  return { results: max ? results.slice(0, max) : results, total, complete, nextPage };
}

export function extractSearchCards(html, baseUrl, onDuplicate) {
  const $ = cheerio.load(html);
  const cards = [];
  $('#job-offers-wrapper a[id^="teaser_job_offer_"]').each((_, element) => {
    const href = $(element).attr('href');
    const match = href?.match(/\/ausbildungsplatz\/(\d+)/);
    if (!match) return;
    cards.push({
      refnr: match[1],
      url: new URL(href, baseUrl).toString(),
    });
  });
  return uniqueCards(cards, { onDuplicate });
}

function extractNextUrl(html, baseUrl) {
  const $ = cheerio.load(html);
  const href = $('link[rel="next"]').attr('href') || $('a[rel="next"]').attr('href');
  return href ? new URL(href, baseUrl) : null;
}
