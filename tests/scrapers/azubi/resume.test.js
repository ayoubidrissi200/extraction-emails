import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fields } from '../../../core/offer.js';
import { run } from '../../../scrapers/azubi/index.js';

test('reprend un journal ancien sans jamais modifier les fichiers d’origine', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'azubi-import-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const url = 'https://www.azubi.de/suche?text=Test';
  const fromCheckpoint = path.join(root, 'prior.checkpoint.json');
  const card = { refnr: '1', url: 'https://www.azubi.de/ausbildungsplatz/1' };
  const meta = JSON.stringify({
    version: 1, sourceUrl: url, search: { results: [card], complete: true, nextPage: 2 },
  });
  const offer = { ...Object.fromEntries(fields.map((key) => [key, null])), ...card, email: ['a@example.de'] };
  const events = JSON.stringify({ status: 'success', refnr: '1', offer }) + '\n{"status"';
  await writeFile(fromCheckpoint, meta);
  await writeFile(fromCheckpoint + 'l', events);
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('Fiche déjà enregistrée'));
  const options = { fromCheckpoint, runsDir: path.join(root, 'jobs') };
  const result = await run({ url, options });
  assert.deepEqual(result, [{ source: 'azubi', ...offer }]);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(await readFile(fromCheckpoint, 'utf8'), meta);
  assert.equal(await readFile(fromCheckpoint + 'l', 'utf8'), events);
});
