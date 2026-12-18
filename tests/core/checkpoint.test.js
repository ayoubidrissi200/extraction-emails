import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCheckpoint } from '../../core/storage/checkpoint.js';

test('reprend les détails enregistrés et répare un événement tronqué', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'aa-checkpoint-'));
  const paths = {
    checkpoint: path.join(directory, 'run.checkpoint.json'),
    events: path.join(directory, 'run.checkpoint.jsonl'),
  };
  const sourceUrl = 'https://www.arbeitsagentur.de/jobsuche/suche?was=Beispiel';
  try {
    const first = await createCheckpoint(paths, sourceUrl, false);
    const offer = { refnr: '10001-1-S', title: 'Test' };
    await first.recordSuccess(offer);
    await first.close();
    await writeFile(paths.events, `${await readFile(paths.events, 'utf8')}\n{"status":"success"`, 'utf8');

    const resumed = await createCheckpoint(paths, sourceUrl, true);
    assert.equal(resumed.offers.get(offer.refnr).title, 'Test');
    await resumed.recordSuccess({ refnr: '10001-2-S', title: 'Second' });
    await resumed.close();

    const events = (await readFile(paths.events, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
    assert.equal(events.length, 2);
    assert.equal(events[1].offer.refnr, '10001-2-S');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
