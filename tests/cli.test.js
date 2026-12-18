import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../cli.js';
import { getScraper, scrapers } from '../scrapers/index.js';

test('expose les quatre sources, refuse les identifiants étrangers', () => {
  assert.deepEqual(Object.keys(scrapers), ['arbeitsagentur', 'azubi', 'ausbildung-de', 'aubi-plus']);
  assert.throws(() => getScraper('constructor'), /inconnu/);
  assert.throws(() => parseArgs(['--site', 'azubi']), /--url/);
  assert.throws(() => parseArgs(['--site', 'azubi', '--url', 'x', '--grouped']), /incompatible/);
  assert.throws(() => parseArgs(['--variant= ']), /manquante/);
  assert.throws(() => parseArgs(['--max=-1']), /incorrecte/);
});

test('préserve les options spécifiques et le filtre email du site', () => {
  const base = ['--site', 'aubi-plus', '--url=https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Test'];
  const { options } = parseArgs([...base, '--page-size=50', '--variant', 'A', '--variant=B']);
  assert.deepEqual(options, { requireEmail: false, pageSize: 50, variants: ['A', 'B'] });
  assert.equal(parseArgs([...base, '--require-email']).options.requireEmail, true);
  const other = ['--site=ausbildung-de', '--url', 'https://www.ausbildung.de/suche/?search=A'];
  assert.equal(parseArgs(other).options.requireEmail, true);
  assert.deepEqual(parseArgs([...other, '--grouped', '--resume', '--no-require-email']).options,
    { requireEmail: false, grouped: true, resume: true });
});
