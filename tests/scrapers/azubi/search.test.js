import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient } from '../../../core/httpClient.js';
import { searchAllPages } from '../../../scrapers/azubi/search.js';
import { parseOffer } from '../../../scrapers/azubi/offerParser.js';

const client = () => createHttpClient({
  source: 'azubi', domain: 'azubi.de', delayMs: 0, retries: 1, timeoutMs: 3000,
}, {});

test('reprend sur la page suivante de la liste indiquée par la redirection Azubi', async (t) => {
  const baseUrl = 'https://www.azubi.de/suche?location=Berlin&radius=30';
  const path = '/ausbildungsplatz/stadt/berlin?radius=30';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (href, options) => {
    calls.push(href);
    assert.equal(options.redirect, 'manual');
    if (calls.length === 1) return new Response(null, { status: 302, headers: { Location: path } });
    const id = calls.length;
    return new Response('<div id="job-offers-wrapper"><a id="teaser_job_offer_' + id
      + '" href="/ausbildungsplatz/' + id + '"></a></div>'
      + (id === 2 ? '<link rel="next" href="' + path + '&page=2">' : ''));
  });
  const checkpoint = { search: { results: [] }, async saveSearch(state) { this.search = state; } };
  const input = { api: client(), baseUrl, filters: { location: 'Berlin' }, checkpoint, logger: { progress() {} } };
  await searchAllPages({ ...input, max: 1 });
  const resumed = await searchAllPages(input);
  assert.deepEqual(calls, [baseUrl + '&page=1', 'https://www.azubi.de' + path, 'https://www.azubi.de' + path + '&page=2']);
  assert.deepEqual(resumed.results.map((card) => card.refnr), ['2', '3']);
  assert.equal(resumed.complete, true);
});

test('bloque les redirections vers un domaine externe, une page sans offres ou une boucle', async (t) => {
  const input = {
    api: client(), baseUrl: 'https://www.azubi.de/suche?text=Pflege',
    checkpoint: { search: { results: [] } }, logger: { progress() {} },
  };
  let destination;
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 302, headers: { Location: destination } }));
  destination = 'https://example.org/suche';
  await assert.rejects(searchAllPages(input), /azubi.de/);
  destination = '/impressum';
  await assert.rejects(searchAllPages(input), /liste d’offres/);
  assert.equal(fetch.mock.callCount(), 2);
  destination = '/suche';
  await assert.rejects(searchAllPages(input), /Trop de redirections/);
  assert.equal(fetch.mock.callCount(), 6);
});

test('évite une boucle si Azubi sert à nouveau la première page', async () => {
  const html = '<link rel="next" href="?page=2"><div id="job-offers-wrapper">'
    + '<a id="teaser_job_offer_5" href="/ausbildungsplatz/5"></a></div>';
  const checkpoint = { search: { results: [], nextPage: 2 } };
  await assert.rejects(searchAllPages({
    api: { async getHtml() { return html; } }, checkpoint, baseUrl: 'https://www.azubi.de/stadt/berlin',
    logger: { progress() {} },
  }), /page déjà parcourue/);
});

test('suit rel=next et élimine les doublons entre les pages', async () => {
  const calls = [];
  const card = (id) => '<a id="teaser_job_offer_' + id + '" href="/ausbildungsplatz/' + id + '"></a>';
  const api = { async getHtml(url) {
    calls.push(new URL(url).searchParams.get('page'));
    const cards = calls.length === 1 ? card(5) + '<link rel="next" href="?page=2">' : card(5) + card(6);
    return '<div id="job-offers-wrapper">' + cards + '</div>';
  } };
  const checkpoint = { search: { results: [] }, async saveSearch(state) { this.search = state; } };
  const state = await searchAllPages({
    api, checkpoint, baseUrl: 'https://www.azubi.de/suche?text=Test',
    filters: { text: 'Test' }, logger: { progress() {} },
  });
  assert.deepEqual(calls, ['1', '2']);
  assert.deepEqual(state.results.map((card) => card.refnr), ['5', '6']);
  assert.equal(checkpoint.search.complete, true);
});

test('lit JobPosting, les dates partielles et les emails mailto', () => {
  const html = '<script type="application/ld+json">{"@type":"JobPosting","title":"Pflege"}</script>'
    + '<span><svg role="img"><title>Beginn</title></svg><span>Oktober 2027</span></span>'
    + '<a href="mailto:Jobs@example.org?subject=Test">Bewerben</a>';
  const offer = parseOffer({ refnr: '12' }, html);
  assert.equal(offer.metier, 'Pflege');
  assert.equal(offer.date_debut, '2027-10');
  assert.deepEqual(offer.email, ['jobs@example.org']);
});
