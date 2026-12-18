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

test('accepte la liste par métier sans mot-clé et conserve son chemin pour la pagination', () => {
  const url = 'https://www.azubi.de/beruf/ausbildung-pflegefachfrau/ausbildungsplaetze';
  const { sourceUrl, filters } = parseSearchUrl(url);
  assert.equal(sourceUrl, url);
  assert.equal(buildSearchUrl(sourceUrl, filters, 2), url + '?page=2');
});

test('accepte les listes filtrées et les recherches sans text', () => {
  for (const path of [
    '/suche?location=Berlin', '/suche?positions[]=1', '/ausbildungsplatz',
    '/beruf/ausbildung-pflegefachfrau/ausbildungsplaetze/stadt/berlin',
    '/ausbildungsplatz/stadt/berlin', '/stadt/berlin', '/bundesland/bayern',
    '/ausbildungsplatz/bereich/pflege', '/bereich/pflege/stadt/berlin',
    '/ausbildungsplaetze-2027', '/duale-studienplaetze/stadt/berlin',
  ]) {
    const url = 'https://www.azubi.de' + path;
    assert.equal(parseSearchUrl(url).sourceUrl, url);
  }
});

test('normalise le lien envoyé à Azubi en conservant les filtres répétés et l’URL de reprise', () => {
  const url = 'https://azubi.de/suche/?radius=50&positions[]=1&positions[]=3&page=7#offres';
  const { sourceUrl, filters } = parseSearchUrl(url);
  assert.equal(sourceUrl, url);
  const page = new URL(buildSearchUrl(sourceUrl, filters));
  assert.equal(page.hostname, 'www.azubi.de');
  assert.equal(page.pathname, '/suche');
  assert.equal(page.hash, '');
  assert.deepEqual([...page.searchParams], [['radius', '50'], ['positions[]', '1'], ['positions[]', '3'], ['page', '1']]);
});

test('refuse les liens isolés, les pages sans liste et les adresses non sûres', () => {
  for (const path of ['/', '/beruf/ausbildung-pflegefachfrau', '/ausbildungsplatz/123-p-job', '/impressum']) {
    assert.throws(() => parseSearchUrl('https://www.azubi.de' + path), /liste d’offres/);
  }
  for (const origin of ['http://azubi.de', 'https://azubi.de.example.org', 'https://azubi.de:8080', 'https://a@azubi.de']) {
    assert.throws(() => parseSearchUrl(origin + '/suche'), /azubi/);
  }
});
