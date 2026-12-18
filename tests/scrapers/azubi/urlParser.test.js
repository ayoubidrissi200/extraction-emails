import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, parseSearchUrl } from '../../../scrapers/azubi/urlParser.js';

test('parse les paramètres text et location azubi.de', () => {
  const result = parseSearchUrl('https://www.azubi.de/suche?text=Ausbildung+als+Pflegefachmann&location=Dortmund');
  assert.deepEqual(result.filters, {
    text: 'Ausbildung als Pflegefachmann',
    location: 'Dortmund',
  });
  assert.equal(result.refnr, null);
});

test('construit les URL de pages suivantes', () => {
  const result = parseSearchUrl('https://www.azubi.de/suche?text=Pflege&location=');
  const nextUrl = new URL(buildSearchUrl(result.sourceUrl, result.filters, 2));
  assert.equal(nextUrl.searchParams.get('text'), 'Pflege');
  assert.equal(nextUrl.searchParams.get('location'), '');
  assert.equal(nextUrl.searchParams.get('page'), '2');
});

test('rejette une URL étrangère', () => {
  assert.throws(() => parseSearchUrl('https://example.com/suche?text=Pflege'), /azubi/);
});
