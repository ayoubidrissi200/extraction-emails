import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { createApp } from '../../server/app.js';
import { JobManager } from '../../server/jobManager.js';
import { filterRows } from '../../server/results.js';

async function setup(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'extraction-api-'));
  const manager = new JobManager(root);
  const server = createApp(manager).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const request = globalThis.fetch;
  t.after(async () => {
    await manager.shutdown();
    server.close();
    server.closeAllConnections();
    await rm(root, { recursive: true, force: true });
  });
  const call = (route, data) => request(base + route, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  return { manager, call, root };
}

const params = {
  site: 'azubi', url: 'https://www.azubi.de/suche?text=Test', options: { delay: 10, concurrency: 1 },
};

test('refuse les chemins, sites, ports et options non prévus', async (t) => {
  const { call } = await setup(t);
  for (const input of [
    { ...params, options: { fromCheckpoint: 'x' } }, { ...params, site: 'unknown' },
    { ...params, url: 'https://www.azubi.de:4000/suche?text=A' },
    { ...params, url: 'https://example.org/suche?text=A' }, { ...params, options: { max: -2 } },
  ]) assert.equal((await call('/jobs', input)).status, 400);
  assert.equal((await call('/jobs/invalide')).status, 400);
});

test('l’API accepte une liste Azubi par métier et extrait les emails des fiches', async (t) => {
  const { manager, call } = await setup(t);
  const url = 'https://www.azubi.de/beruf/ausbildung-pflegefachfrau/ausbildungsplaetze';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (href) => {
    calls.push(href);
    return new Response(calls.length === 1
      ? '<div id="job-offers-wrapper"><a id="teaser_job_offer_12" href="/ausbildungsplatz/12"></a></div>'
      : '<a href="mailto:jobs@example.org">Kontakt</a>');
  });
  const response = await call('/jobs', { ...params, url });
  assert.equal(response.status, 202);
  const job = await response.json();
  await manager.active.get(job.id)?.finished;
  const result = await (await call('/jobs/' + job.id + '/results')).json();
  assert.deepEqual(calls, [url + '?page=1', 'https://www.azubi.de/ausbildungsplatz/12']);
  assert.equal(result.total, 1);
  assert.deepEqual(result.rows[0].email, ['jobs@example.org']);
});

test('API et flux SSE, pause persistante, reprise, arrêt, résultats et exports filtrés', async (t) => {
  const { manager, call, root } = await setup(t);
  const response = await call('/events');
  const reader = response.body.getReader();
  await reader.read();
  let pending = true;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (value, options) => {
    const name = new URL(value).pathname;
    calls.push(name);
    if (name === '/suche') return new Response('<div id="job-offers-wrapper">'
      + [1, 2].map((n) => '<a id="teaser_job_offer_' + n + '" href="/ausbildungsplatz/' + n + '"></a>').join('') + '</div>');
    if (pending && name.endsWith('2')) await sleep(10000, null, { signal: options.signal });
    const town = name.endsWith('1') ? 'Berlin' : 'Bonn';
    const job = { '@type': 'JobPosting', title: '=1+2', jobLocation: { address: { addressLocality: town } } };
    return new Response('<script type="application/ld+json">' + JSON.stringify(job)
      + '</script><a href="mailto:test@example.de">Mail</a>');
  });
  async function until(fn) {
    for (let i = 0; i < 150; i++) {
      if (await fn()) return;
      await sleep(10);
    }
    assert.fail('État attendu non atteint');
  }
  const started = await call('/jobs', params);
  assert.equal(started.status, 202);
  const job = await started.json();
  const route = '/jobs/' + job.id;
  const chunk = await reader.read();
  assert.match(new TextDecoder().decode(chunk.value), new RegExp(job.id));
  await reader.cancel();
  await until(() => calls.length === 3);
  assert.equal((await (await call(route + '/pause', {})).json()).state, 'paused');
  assert.equal((await new JobManager(root).get(job.id)).state, 'paused');
  assert.equal((await (await call(route + '/results')).json()).total, 1);
  assert.equal((await (await call(route + '/stop', {})).json()).state, 'stopped');
  pending = false;
  assert.equal((await call(route + '/resume', {})).status, 202);
  await until(() => !manager.active.has(job.id));
  assert.equal((await manager.get(job.id)).state, 'completed');
  assert.deepEqual(calls, ['/suche', '/ausbildungsplatz/1', '/ausbildungsplatz/2', '/ausbildungsplatz/2']);
  assert.equal((await (await call('/jobs')).json()).length, 1);
  assert.equal((await (await call('/results?limit=1')).json()).total, 2);
  const json = await (await call(route + '/export/json?city=bonn')).json();
  assert.equal(json.length, 1);
  assert.equal(json[0].ville, 'Bonn');
  assert.match(await (await call('/export/csv?city=berlin')).text(), /"'=1\+2"/);
  const xls = new Uint8Array(await (await call('/export/xlsx?city=berlin')).arrayBuffer());
  const sheet = strFromU8(unzipSync(xls)['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /Berlin/);
  assert.doesNotMatch(sheet, /Bonn/);
  assert.ok((await (await call(route + '/logs')).json()).length >= 5);
});

test('filtre les dates allemandes, partielles ou multiples et trie les offres', () => {
  const rows = ['01.03.2027 / 01.09.2027', '2027-09', '2027-09-11', 'Ab sofort']
    .map((date_debut, i) => ({ date_debut, entreprise: 'Klinik ' + i, email: i ? ['a@b.de'] : [] }));
  assert.deepEqual(filterRows(rows, { from: '2027-09-01', to: '2027-09-04', sort: 'entreprise', order: 'desc' }),
    [rows[1], rows[0]]);
  assert.deepEqual(filterRows(rows, { q: 'klinik', email: 'no' }), [rows[0]]);
});
