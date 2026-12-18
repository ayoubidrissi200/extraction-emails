import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, parseSearchUrl } from '../../../scrapers/aubi-plus/urlParser.js';

test('décode mSuggest et extrait les filtres aubi-plus', () => {
  const result = parseSearchUrl(
    'https://www.aubi-plus.de/suchmaschine/suche/?s=relevanz&anzahl=10'
    + '&fLand%5B0%5D=deutschland&mSuggest=Pflegefachmann%20/%20Pflegefachfrau',
  );

  assert.equal(result.filters.text, 'Pflegefachmann / Pflegefachfrau');
  assert.equal(result.filters.params['fLand[0]'], 'deutschland');
  assert.equal(result.filters.params.anzahl, '10');
  assert.equal(result.refnr, null);
});

test('construit les pages avec seite et page-size', () => {
  const parsed = parseSearchUrl(
    'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflege&anzahl=10&fGeo=25',
  );
  const pageTwo = new URL(buildSearchUrl(parsed.sourceUrl, parsed.filters, 2, 50));

  assert.equal(pageTwo.searchParams.get('seite'), '2');
  assert.equal(pageTwo.searchParams.get('anzahl'), '50');
  assert.equal(pageTwo.searchParams.get('mSuggest'), 'Pflege');
  assert.equal(pageTwo.searchParams.get('fGeo'), '25');
});

test('rejette une URL étrangère', () => {
  assert.throws(
    () => parseSearchUrl('https://example.com/suchmaschine/suche/?mSuggest=Pflege'),
    /aubi-plus/,
  );
});
