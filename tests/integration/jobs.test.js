import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { getScraper } from '../../scrapers/index.js';

const url = 'https://www.azubi.de/suche?text=Test';
const search = '<div id="job-offers-wrapper">'
  + '<a id="teaser_job_offer_1" href="/ausbildungsplatz/1"></a>'
  + '<a id="teaser_job_offer_2" href="/ausbildungsplatz/2"></a></div>';

async function workspace(t) {
  const runsDir = await mkdtemp(path.join(os.tmpdir(), 'extraction-test-'));
  t.after(() => rm(runsDir, { force: true, recursive: true }));
  return { runsDir, delay: 0, concurrency: 1 };
}

test('deux collectes identiques et une collecte en erreur restent indépendantes', async (t) => {
  const options = await workspace(t);
  t.mock.method(globalThis, 'fetch', async (value) => {
    const u = new URL(value);
    if (u.hostname === 'www.aubi-plus.de') return new Response('', { status: 403 });
    return new Response(u.pathname === '/suche' ? search : '<p>test@example.org</p>');
  });
  const jobs = await Promise.allSettled([
    getScraper('azubi').run({ url, options }),
    getScraper('azubi').run({ url, options: { ...options, max: 1 } }),
    getScraper('aubi-plus').run({ url: 'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=A', options }),
  ]);
  assert.deepEqual(jobs.map((job) => job.status), ['fulfilled', 'fulfilled', 'rejected']);
  assert.match(jobs[2].reason.message, /403/);
  assert.equal(jobs[0].value.length, 2);
  assert.equal(jobs[1].value.length, 1);
  const ids = await readdir(options.runsDir);
  assert.equal(ids.length, 3);
  const states = await Promise.all(ids.map(async (id) => {
    const data = await readFile(path.join(options.runsDir, id, 'job.json'), 'utf8');
    return JSON.parse(data).state;
  }));
  assert.deepEqual(states.sort(), ['completed', 'completed', 'failed']);
});

test('annulation après une fiche, verrou de reprise puis reprise ciblée', async (t) => {
  const options = await workspace(t);
  const { run } = getScraper('azubi');
  const controller = new AbortController();
  const calls = [];
  let jobId;
  t.mock.method(globalThis, 'fetch', async (value) => {
    const page = new URL(value).pathname;
    calls.push(page);
    if (page === '/suche') {
      await assert.rejects(run({ url, options: { ...options, jobId } }), /déjà en cours/);
      return new Response(search);
    }
    return new Response('<p>job@example.de</p>');
  });
  const onProgress = (event) => {
    jobId = event.jobId;
    if (event.offers === 1) controller.abort();
  };
  await assert.rejects(run({ url, options, signal: controller.signal, onProgress }), { name: 'AbortError' });
  const dir = path.join(options.runsDir, jobId);
  assert.equal(JSON.parse(await readFile(path.join(dir, 'job.json'), 'utf8')).state, 'stopped');
  const journal = await readFile(path.join(dir, 'events.jsonl'), 'utf8');
  assert.equal(JSON.parse(journal).refnr, '1');
  assert.deepEqual(calls, ['/suche', '/ausbildungsplatz/1']);
  const result = await run({ url, options: { ...options, jobId } });
  assert.equal(result.length, 2);
  assert.deepEqual(calls, ['/suche', '/ausbildungsplatz/1', '/ausbildungsplatz/2']);
});
