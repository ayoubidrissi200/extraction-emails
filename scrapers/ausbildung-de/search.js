import * as cheerio from 'cheerio';
import { uniqueCards } from '../../core/dedupe.js';
import { buildSearchUrl } from './urlParser.js';
import { repairMojibake } from '../../core/text.js';

const dedupeSearchCards = (items, onDuplicate) => uniqueCards(items, {
  group: (item) => item.clusterId, onDuplicate,
});

export async function searchAllPages({
  api,
  baseUrl,
  filters,
  max,
  checkpoint,
  logger,
  titleInclude = '',
  nextActionId,
}) {
  // Reconstruire les anciens index par groupe en conservant le cache par UUID.
  const state = checkpoint.search.paginationVersion === 2 ? checkpoint.search : {};
  const searchUrl = new URL(buildSearchUrl(baseUrl, filters));
  // Le tri par pertinence peut déplacer les groupes entre deux pages.
  if (!searchUrl.searchParams.has('sortOrder')) searchUrl.searchParams.set('sortOrder', 'Aktualität');
  const params = Object.fromEntries(searchUrl.searchParams);

  let results = state.results ?? [];
  let nextPage = state.nextPage ?? 1;
  let total = state.total ?? null;
  let totalVacancies = state.totalVacancies ?? null;
  let complete = state.complete ?? false;
  let actionOffset = state.actionOffset ?? 0;
  let scanPass = state.scanPass ?? 1;
  let loadedCount = state.loadedCount ?? 0;
  let selected = filterByTitle(results, titleInclude);

  while (!complete && (!max || selected.length < max)) {
    let page;
    if (nextPage === 1) {
      page = parseSearchPage(await api.getHtml(searchUrl.href), baseUrl, logger.duplicate);
    } else {
      let response;
      try {
        response = await api.postServerAction(
          searchUrl.href, nextActionId, [{ ...params, from: actionOffset, size: 100 }], searchUrl.href,
        );
      } catch (error) {
        if (error.status === 400 || error.status === 404) throw nextActionObsoleteError();
        throw error;
      }
      try {
        page = parseActionResponse(response, baseUrl, logger.duplicate);
      } catch {
        throw nextActionObsoleteError();
      }
    }

    total = page.total ?? total;
    totalVacancies = page.totalVacancies ?? totalVacancies;
    const previousCount = results.length;
    results = dedupeSearchCards([...results, ...page.cards], logger.duplicate);
    selected = filterByTitle(results, titleInclude);
    // Le décalage compte les résultats bruts, y compris les doublons et titres exclus.
    loadedCount += page.received;
    actionOffset += page.received;
    if (total == null) {
      complete = page.hasMore === false || page.received === 0
        || (nextPage > 1 && results.length === previousCount);
    } else {
      complete = results.length >= total;
      if (!complete && (actionOffset >= total || page.received === 0)) {
        if (scanPass >= 3) {
          throw new Error(`Recherche incomplète : ${results.length}/${total} groupes d’annonces récupérés.`);
        }
        actionOffset = 0;
        scanPass += 1;
      }
    }
    const loadedVacancies = sumVacancies(results);
    await checkpoint.saveSearch({
      paginationVersion: 2,
      results,
      total,
      totalVacancies,
      nextPage: nextPage + 1,
      complete,
      loadedCount,
      loadedVacancies,
      actionOffset,
      scanPass,
    });
    logger.progress(`Page ${nextPage} : ${results.length}/${total ?? '?'} groupes, `
      + `${loadedVacancies}/${totalVacancies ?? '?'} places`);
    nextPage += 1;
  }

  return {
    results: max ? selected.slice(0, max) : selected,
    groups: results.length,
    total,
    totalVacancies,
    loadedVacancies: sumVacancies(results),
    complete,
    nextPage,
  };
}

export function extractSearchCards(html, baseUrl, titleInclude = '') {
  return filterByTitle(parseSearchPage(html, baseUrl).cards, titleInclude);
}

function parseSearchPage(html, baseUrl, onDuplicate) {
  const $ = cheerio.load(html);
  const embedded = readSearchResults($);
  const hits = embedded?.hits.primary ?? [];
  const byRef = new Map(hits.map((hit) => [hit.vacancyData?.vacancyPublicId, hit]));
  const cards = [];
  $('a[href*="/stellen/"]').each((_, element) => {
    const href = $(element).attr('href');
    const match = href?.match(/\/stellen\/[^/?#]+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i);
    if (!match) return;
    const title = normalize($(element).find('[data-testid="jp-title"]').text());
    const company = normalize($(element).find('[data-testid="jp-customer"]').text()).replace(/^bei\s+/i, '');
    const location = normalize($(element).find('[data-testid="jp-branches"]').text());
    const start = normalize($(element).find('[data-testid="jp-starting-at"]').text());
    const hit = byRef.get(match[1]);
    const vacancies = hit
      ? publishedVacancies(hit.vacancyData)
      : parseVacancyCount($(element).find('[data-testid="jp-vacancies"]').text());
    cards.push({
      clusterId: hit?.jobPostingClusterData?.id ?? null,
      refnr: match[1],
      url: new URL(href, baseUrl).toString(),
      title,
      company,
      location,
      start,
      vacancies,
    });
  });
  return {
    cards: dedupeSearchCards(cards, onDuplicate),
    received: hits.length || cards.length,
    total: embedded?.meta?.resultsCount ?? null,
    totalVacancies: embedded?.meta?.vacanciesCount
      ?? parseVacancyCount($('[data-testid="search-result-title"]').first().text()),
    hasMore: hasLoadMoreButton($),
  };
}

// Les données JSON de la première page sont parfois réparties entre plusieurs scripts.
function readSearchResults($) {
  const chunks = [];
  for (const script of $('script:not([src])').toArray()) {
    const match = $(script).text().trim().match(/^self\.__next_f\.push\((\[1,.*\])\);?$/s);
    if (!match) continue;
    try {
      chunks.push(JSON.parse(match[1])[1]);
    } catch {
      // Les cartes HTML restent exploitables.
    }
  }
  for (const line of chunks.join('').split('\n')) {
    if (!line.includes('"searchResults":')) continue;
    let results;
    try {
      JSON.parse(line.slice(line.indexOf(':') + 1), (key, value) => {
        if (key === 'searchResults' && Array.isArray(value?.hits?.primary)) results = value;
        return value;
      });
    } catch {
      continue;
    }
    if (results) return results;
  }
  return null;
}

function publishedVacancies(vacancy) {
  if (vacancy.corporationDisplayVacancyCounts === false) return null;
  return Number.isInteger(vacancy.vacancyCount) && vacancy.vacancyCount >= 0
    ? vacancy.vacancyCount : null;
}

export function parseActionResponse(text, baseUrl, onDuplicate) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Réponse Server Action vide.');
  }

  let primary = null;
  let total = null;
  let totalVacancies = null;
  const lines = text.split(/\r?\n/).filter((line) => line.trim());

  for (const line of lines) {
    const match = line.match(/^([^:]+):(.*)$/);
    if (!match) throw new Error('Ligne RSC inattendue.');
    let payload;
    try {
      payload = JSON.parse(match[2]);
    } catch {
      throw new Error('Payload RSC invalide.');
    }
    if (Array.isArray(payload?.data?.hits?.primary)) {
      primary = payload.data.hits.primary;
      total = payload.data.meta?.resultsCount ?? null;
      totalVacancies = payload.data.meta?.vacanciesCount ?? null;
    }
  }

  if (!Array.isArray(primary)) {
    throw new Error('Réponse RSC sans liste primary.');
  }

  const cards = primary.map((hit) => {
    const vacancy = hit?.vacancyData;
    const slug = vacancy?.slug;
    const refnr = extractRefnr(slug);
    if (!vacancy || !slug || !refnr) return null;
    const title = normalize(vacancy.title);
    return {
      clusterId: hit.jobPostingClusterData?.id ?? null,
      refnr,
      url: new URL(`/stellen/${slug}/`, baseUrl).toString(),
      title,
      company: normalize(vacancy.corporationName),
      location: normalize(vacancy.location),
      start: vacancy.startsNoEarlierThan,
      vacancies: publishedVacancies(vacancy),
    };
  }).filter(Boolean);

  return { cards: dedupeSearchCards(cards, onDuplicate), received: primary.length, total, totalVacancies };
}

function filterByTitle(cards, titleInclude) {
  if (!titleInclude) return cards;
  return cards.filter((card) =>
    card.title.toLowerCase().includes(titleInclude.toLowerCase()));
}

function sumVacancies(cards) {
  return cards.reduce((sum, card) => sum + (card.vacancies || 0), 0);
}

function parseVacancyCount(value) {
  const match = normalize(value).replace(/[.\s]/g, '').match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function extractRefnr(slug) {
  return slug?.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)?.[1] || null;
}

function nextActionObsoleteError() {
  return new Error('next-action obsolète : recapturer l’ID dans l’onglet Network');
}

function hasLoadMoreButton($) {
  return $('button').toArray().some((element) =>
    normalize($(element).text()) === 'Mehr Ergebnisse laden');
}

function normalize(value) {
  return repairMojibake(value)?.replace(/\s+/g, ' ').trim() || '';
}
