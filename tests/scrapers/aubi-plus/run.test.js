import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { run } from '../../../scrapers/aubi-plus/index.js';

test('fusionne les variantes sans écraser le premier export et reprend les fiches par catégorie', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'aubiplus-'));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const queries = [];
  const details = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const { pathname, searchParams } = new URL(input);
    if (pathname === '/suchmaschine/suche/') {
      const term = searchParams.get('mSuggest');
      queries.push(term);
      assert.equal(searchParams.get('fGeo'), '25');
      const base = '<h2><a href="/ausbildung/pflege-123/">Pflege</a></h2>';
      const job = '<h2><a href="/stelle/klinik-123/">Klinik</a></h2>';
      return new Response(term === 'Pflegefachkraft' ? base + job : base);
    }
    details.push(pathname);
    return new Response('<h1>Pflege</h1>');
  });
  const url = 'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflege&fGeo=25';
  const first = await run({ url, options: { runsDir: directory, delay: 0 } });
  queries.length = 0;
  details.length = 0;
  const options = { runsDir: directory, delay: 0, variants: ['Pflegefachkraft', 'Pflegefachkraft'] };
  const combined = await run({ url, options });
  assert.equal(first.length, 1);
  const offers = combined;
  assert.deepEqual(offers.map((o) => o.recherches), [['Pflege', 'Pflegefachkraft'], ['Pflegefachkraft']]);
  assert.equal(offers[1].titre, 'Klinik');
  const resumed = await run({ url, options: { ...options, resume: true } });
  assert.deepEqual(resumed, offers);
  assert.deepEqual(queries, ['Pflege', 'Pflegefachkraft']);
  assert.deepEqual(details, ['/ausbildung/pflege-123/', '/stelle/klinik-123/']);
  await assert.rejects(run({ url, options: { ...options, variants: ['Autre'], resume: true } }), /variantes/);
});

test('conserve les annonces sans email et reprend uniquement les détails manquants', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'aubiplus-'));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const url = 'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflege';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const { pathname } = new URL(input);
    calls.push(pathname);
    if (pathname === '/suchmaschine/suche/') {
      return new Response('<h2><a href="/ausbildung/pflege-123/">Pflege</a></h2>'
        + '<h2><a href="/schuelerpraktikum/pflege-456/">Praktikum</a></h2>');
    }
    if (pathname.endsWith('-456/') && calls.length === 3) {
      return new Response('', { status: 404 });
    }
    return new Response('<h1>Pflege</h1><div id="stellenbeschreibung">'
      + '<div class="user-input">Beschreibung</div></div>');
  });
  const first = await run({ url, options: { runsDir: directory, delay: 0, concurrency: 1 } });
  assert.equal(first.length, 2);
  const initial = first;
  assert.deepEqual(initial[0].email, []);
  assert.equal(initial[1].titre, 'Praktikum');
  assert.match(initial[1].erreur_detail, /404/);

  const resumed = await run({ url, options: { runsDir: directory, delay: 0, resume: true } });
  assert.equal(resumed.length, 2);
  assert.equal(resumed.filter((row) => row.erreur_detail).length, 0);
  assert.deepEqual(calls.slice(3), ['/schuelerpraktikum/pflege-456/']);
});
