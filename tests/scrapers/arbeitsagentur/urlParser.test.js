import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSearchUrl } from '../../../scrapers/arbeitsagentur/urlParser.js';

test('mappe Ausbildung, paramètres de recherche et id', () => {
  const result = parseSearchUrl('https://www.arbeitsagentur.de/jobsuche/suche?was=Berufskraftfahrer%2Fin&wo=Berlin&umkreis=25&suchbereich=ausbildung&id=16818-100910857-S');
  assert.deepEqual(result.filters, {
    was: 'Berufskraftfahrer/in',
    wo: 'Berlin',
    umkreis: '25',
    angebotsart: '4',
  });
  assert.equal(result.refnr, '16818-100910857-S');
});

test('respecte angebotsart explicite et accepte les filtres API connus', () => {
  const result = parseSearchUrl('https://www.arbeitsagentur.de/jobsuche/suche?was=Pflege&suchbereich=ausbildung&angebotsart=34&arbeitgeber=Beispiel&pav=false');
  assert.equal(result.filters.angebotsart, '34');
  assert.equal(result.filters.arbeitgeber, 'Beispiel');
  assert.equal(result.filters.pav, 'false');
});

test('rejette une URL étrangère', () => {
  assert.throws(() => parseSearchUrl('https://example.com/jobsuche/suche'), /arbeitsagentur/);
});
