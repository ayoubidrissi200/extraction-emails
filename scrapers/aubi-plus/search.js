import * as cheerio from 'cheerio';
import { uniqueCards } from '../../core/dedupe.js';
import { buildSearchUrl } from './urlParser.js';

// Les stages et les emplois ont chacun leur propre série de numéros.
export function offerKey({ url, refnr }) {
  const category = url?.match(/\/(schuelerpraktikum|stelle)\//)?.[1];
  return category ? `${category}:${refnr}` : refnr;
}

const PAGINATION_VERSION = 5;

export async function searchAllPages({
  api,
  baseUrl,
  filters,
  max,
  checkpoint,
  logger,
  titleInclude = '',
  pageSize,
}) {
  const state = checkpoint.search.paginationVersion === PAGINATION_VERSION ? checkpoint.search : {};
  let results = state.results ?? [];
  let nextPage = state.nextPage ?? 1;
  let searchUrl = state.nextUrl ?? buildSearchUrl(baseUrl, filters, nextPage, pageSize);
  let total = state.total ?? null;
  let complete = state.complete ?? false;
  let selected = filterByTitle(results, titleInclude);

  while (!complete && (!max || selected.length < max)) {
    const page = parseSearchPage(await api.getHtml(searchUrl), searchUrl, nextPage, logger.duplicate);
    total = page.total ?? total;
    if (page.cards.length === 0 && (total > 0 || nextPage > 1 || page.nextUrl)) {
      throw new Error(`Page ${nextPage} sans annonce alors que des résultats sont attendus.`);
    }
    results = uniqueCards([...results, ...page.cards], { key: offerKey, onDuplicate: logger.duplicate });
    selected = filterByTitle(results, titleInclude);
    // « Plätze » compte les places. Une annonce peut en proposer plusieurs.
    searchUrl = page.nextUrl;
    complete = !searchUrl;

    await checkpoint.saveSearch({
      paginationVersion: PAGINATION_VERSION,
      results,
      total,
      nextPage: nextPage + 1,
      nextUrl: searchUrl,
      complete,
    });
    logger.progress(`Page ${nextPage} : ${results.length} annonces distinctes`);
    nextPage += 1;
  }

  return {
    results: max ? selected.slice(0, max) : selected,
    total,
    complete,
    nextPage,
  };
}

export function extractSearchCards(html, baseUrl, titleInclude = '') {
  return filterByTitle(parseSearchPage(html, baseUrl).cards, titleInclude);
}

function parseSearchPage(html, baseUrl, pageNumber, onDuplicate) {
  const $ = cheerio.load(html);
  const cards = [];

  // Inclut les annonces supplémentaires dans les groupes repliés des entreprises.
  $('h2 a[href]').each((_, element) => {
    const href = $(element).attr('href');
    const url = new URL(href, baseUrl);
    if (!isAubiPlusUrl(url)) return;
    const match = url.pathname.match(/^\/(?:ausbildung|duales-studium|schuelerpraktikum|stelle)\/[^/]+-(\d+)\/?$/);
    if (!match) return;

    const heading = $(element).closest('h2');
    const context = heading.closest('.row');
    const title = normalize($(element).text());
    const locationIcon = context.find('i.fa-location-dot').first();
    const location = normalize(locationIcon.next('span').text())
      || normalize(locationIcon.parent().find('span').first().text());
    const dateIcon = context.find('i.fa-calendar-days').first();
    const dates = dateIcon.parent().find('span')
      .map((__, span) => normalize($(span).text()))
      .get()
      .filter(Boolean);

    cards.push({
      refnr: Number(match[1]),
      url: url.toString(),
      title,
      location,
      start: dates.join(' / ') || null,
    });
  });

  return {
    cards: uniqueCards(cards, { key: offerKey, onDuplicate }),
    total: parseTotal($('.suchmaschine-title').first().text()),
    nextUrl: pageNumber ? findNextPage($, baseUrl, pageNumber) : null,
  };
}

function isAubiPlusUrl(url) {
  return url.protocol === 'https:' && ['www.aubi-plus.de', 'aubi-plus.de'].includes(url.host);
}

function findNextPage($, baseUrl, pageNumber) {
  const pager = $('.pagination');
  const current = Number(pager.find('.active a, a[aria-current="true"]').first().text().trim());
  if (current && current !== pageNumber) {
    throw new Error(`Pagination incohérente : page ${current} reçue au lieu de ${pageNumber}.`);
  }
  for (const link of pager.find('a[href]').toArray()) {
    if ($(link).closest('.disabled').length) continue;
    const url = new URL($(link).attr('href'), baseUrl);
    if (isAubiPlusUrl(url) && /^\/suchmaschine\/suche\/?$/.test(url.pathname)
        && Number(url.searchParams.get('seite')) === pageNumber + 1) {
      return url.toString();
    }
  }
  return null;
}

function filterByTitle(cards, titleInclude) {
  if (!titleInclude) return cards;
  return cards.filter((card) =>
    card.title.toLowerCase().includes(titleInclude.toLowerCase()));
}

function parseTotal(value) {
  const match = normalize(value).replace(/\./g, '').match(/(\d+)\s+(?:Plätze|Platz)\b/i);
  return match ? Number(match[1]) : null;
}

function normalize(value) {
  return value?.replace(/\s+/g, ' ').trim() || '';
}
