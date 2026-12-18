import test from 'node:test';
import assert from 'node:assert/strict';
import { searchAllPages } from '../../../scrapers/aubi-plus/search.js';

test('suit la pagination même après une page de doublons et distingue places et annonces', async () => {
  const card = '<h2><a href="/ausbildung/test-123/">Pflege</a></h2>';
  const next = (page) => '<ul class="pagination"><li>'
    + `<a href="?mSuggest=Pflege&fGeo=25&seite=${page}">Suite</a></li></ul>`;
  const pages = [
    '<h2 class="suchmaschine-title">1 Platz</h2>' + card + next(2),
    card + next(3),
    '<h2><a href="/duales-studium/test-456/">Studium</a></h2>'
      + '<div class="collapse"><h2><a href="/schuelerpraktikum/test-789/">Praktikum</a></h2></div>'
      + '<h2><a href="https://example.com/ausbildung/test-999/">Externe</a></h2>'
      + '<ul class="pagination"><li class="disabled"><a href="#">Suite</a></li></ul>',
  ];
  const calls = [];
  const api = {
    async getHtml(url) {
      calls.push(url);
      return pages[calls.length - 1];
    },
  };
  const checkpoint = {
    search: {},
    async saveSearch(search) { this.search = search; },
  };
  const result = await searchAllPages({
    api,
    baseUrl: 'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflege',
    filters: { text: 'Pflege', params: { mSuggest: 'Pflege' } },
    checkpoint,
    logger: { progress() {} },
    pageSize: 10,
  });

  assert.equal(calls.length, 3);
  assert.equal(new URL(calls[1]).searchParams.get('fGeo'), '25');
  assert.equal(result.total, 1);
  assert.deepEqual(result.results.map((item) => item.refnr), [123, 456, 789]);
  assert.equal(result.complete, true);
  assert.equal(checkpoint.search.results.length, 3);
});
