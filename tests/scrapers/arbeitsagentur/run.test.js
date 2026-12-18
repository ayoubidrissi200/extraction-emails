import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { run } from '../../../scrapers/arbeitsagentur/index.js';

const url = 'https://www.arbeitsagentur.de/jobsuche/suche?was=Pflege&suchbereich=ausbildung&id=prio';

test('traite id en priorité, limite les détails, puis reprend sans répétition', async (t) => {
  const runsDir = await mkdtemp(path.join(os.tmpdir(), 'extraction-aa-'));
  t.after(() => rm(runsDir, { recursive: true, force: true }));
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (value) => {
    const request = new URL(value);
    if (request.pathname.endsWith('/jobs')) {
      calls.push('search');
      assert.equal(request.searchParams.get('angebotsart'), '4');
      return Response.json({ ergebnisliste: ['a', 'a', 'b'].map((refnr) => ({ refnr })) });
    }
    const id = Buffer.from(decodeURIComponent(request.pathname.split('/').at(-1)), 'base64').toString();
    calls.push(id);
    return Response.json({ referenznummer: id, email: id === 'b' ? '' : 'a@example.de' });
  });
  const options = { runsDir, delay: 0, max: 1, concurrency: 1 };
  let done;
  const onProgress = (event) => { done = event; };
  const first = await run({ url, options, onProgress });
  assert.equal(first[0].source, 'arbeitsagentur');
  assert.equal(done.duplicates, 1);
  assert.deepEqual(calls, ['prio', 'search']);
  const second = await run({ url, options: { ...options, resume: true, max: 3 }, onProgress });
  assert.deepEqual(second.map((offer) => offer.refnr), ['prio', 'a']);
  assert.deepEqual(calls, ['prio', 'search', 'a', 'b']);
  assert.equal(done.uniqueEmails, 1);
  assert.equal(done.offers, 3);
  assert.deepEqual(JSON.parse(await readFile(done.json, 'utf8')), second);
});
