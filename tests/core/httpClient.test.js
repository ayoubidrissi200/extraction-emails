import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient, parseRetryAfter } from '../../core/httpClient.js';
import { uniqueCards } from '../../core/dedupe.js';

test('dédoublonne par référence, URL de repli et groupe', () => {
  const cards = [{ refnr: 2, group: 4 }, { refnr: '2' }, { refnr: 5, group: 4 }, { url: 'a' }, { url: 'a' }];
  assert.deepEqual(uniqueCards(cards, { group: (card) => card.group }), [cards[0], cards[3]]);
});

test('réessaie les erreurs temporaires et respecte un refus définitif', async (t) => {
  assert.equal(parseRetryAfter('2'), 2000);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('', { status: calls === 1 ? 429 : 403 });
  });
  const api = createHttpClient({ source: 'test', delayMs: 0, retries: 4, timeoutMs: 3000 }, { progress() {} });
  await assert.rejects(api.getHtml('https://example.org'), /403/);
  assert.equal(calls, 2);
});

test('annule une attente sans bloquer les requêtes suivantes', async (t) => {
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('ok');
  });
  const config = { source: 'cancel', delayMs: 50, retries: 2, timeoutMs: 3000 };
  const api = createHttpClient(config, {}, controller.signal);
  await api.getHtml('https://example.org');
  const request = api.getHtml('https://example.org');
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  assert.equal(await createHttpClient(config, {}).getHtml('https://example.org'), 'ok');
  assert.equal(calls, 2);
});
