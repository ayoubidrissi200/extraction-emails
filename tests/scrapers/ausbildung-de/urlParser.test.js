import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSearchUrl } from '../../../scrapers/ausbildung-de/urlParser.js';

test('décode le paramètre search ausbildung.de', () => {
  const result = parseSearchUrl('https://www.ausbildung.de/suche/?search=Pflegefachmann%2F-frau%7C');
  assert.deepEqual(result.filters, {
    text: 'Pflegefachmann/-frau|',
  });
  assert.equal(result.refnr, null);
});

test('rejette une URL étrangère', () => {
  assert.throws(
    () => parseSearchUrl('https://example.com/suche/?search=Pflege'),
    /ausbildung/,
  );
});
