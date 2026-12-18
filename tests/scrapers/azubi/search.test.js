import test from 'node:test';
import assert from 'node:assert/strict';
import { searchAllPages } from '../../../scrapers/azubi/search.js';
import { parseOffer } from '../../../scrapers/azubi/offerParser.js';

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
