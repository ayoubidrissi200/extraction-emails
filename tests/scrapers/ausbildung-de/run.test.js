import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { run } from '../../../scrapers/ausbildung-de/index.js';


function hit(clusterId, location, count) {
  const vacancyPublicId = `00000000-0000-0000-0000-${String(location).padStart(12, '0')}`;
  return {
    jobPostingClusterData: { id: clusterId },
    vacancyData: {
      slug: `stelle-${vacancyPublicId}`,
      vacancyPublicId,
      title: 'Pflege',
      vacancyCount: count ?? 1,
      corporationDisplayVacancyCounts: count !== null,
    },
  };
}

test('exporte les places et les groupes sans doublon de ville, y compris après reprise', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ausbildung-'));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const url = 'https://www.ausbildung.de/suche/?search=Pflege';
  const meta = { resultsCount: 3, vacanciesCount: 5 };
  const first = hit(10, 1, 2);
  const alternate = hit(10, 2, 2);
  const second = hit(11, 3, 3);
  const hidden = hit(12, 4, null);
  const searchResults = { meta, hits: { primary: [first] } };
  const chunk = '1:' + JSON.stringify({ searchResults });
  const offsets = [];
  const details = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new URL(input);
    if (request.pathname.startsWith('/stellen/')) {
      details.push(request.pathname);
      const email = request.pathname.includes(first.vacancyData.slug) ? 'test@example.de' : '';
      return new Response(`<h1>Pflege</h1><p>${email}</p>`);
    }
    assert.equal(request.searchParams.get('sortOrder'), 'Aktualität');
    if (options.method === 'GET') {
      return new Response(`<script>self.__next_f.push(${JSON.stringify([1, chunk])})</script>
        <a href="/stellen/${first.vacancyData.slug}/"><span data-testid="jp-title">Pflege</span></a>
        <button>Mehr Ergebnisse laden</button>`);
    }
    const [{ from }] = JSON.parse(options.body);
    offsets.push(from);
    // Le premier passage répète un groupe sous une autre URL.
    const primary = from === 1 ? [alternate, second] : [first, second, hidden];
    return new Response('1:' + JSON.stringify({ data: { meta, hits: { primary } } }));
  });
  let progress;
  const onProgress = (e) => { progress = e; };
  const limited = await run({ url, onProgress, options: { runsDir: directory, delay: 0, max: 1, requireEmail: false } });
  assert.equal(progress.reportedTotal, 3);
  assert.equal(progress.totalVacancies, 5);
  assert.equal(limited.length, 1);
  assert.deepEqual(offsets, []);

  const options = { runsDir: directory, delay: 0, resume: true, requireEmail: false };
  const full = await run({ url, options, onProgress });
  assert.deepEqual(offsets, [1, 0]);
  assert.equal(progress.errors, 0);
  assert.equal(progress.offers, 3);
  assert.equal(progress.offersWithEmail, 1);
  const places = full;
  assert.equal(places.length, 5);
  assert.ok(places.every((offer) => Object.keys(offer).length === 18 && offer.source === 'ausbildung-de'));
  assert.equal(places.filter((o) => o.refnr === first.vacancyData.vacancyPublicId).length, 2);
  assert.equal(places.filter((o) => o.refnr === second.vacancyData.vacancyPublicId).length, 3);

  const grouped = await run({
    url, options: { ...options, grouped: true },
  });
  assert.deepEqual(grouped.map((o) => o.nombre_places), [2, 3, null]);
  const filtered = await run({ url, options: { runsDir: directory, resume: true } });
  assert.equal(filtered.length, 2);
  assert.equal(details.length, 3);
});
