import { withRetry } from './retry.js';
import { sleep } from './sleep.js';

// Les collectes d’un même site partagent le délai entre départs de requêtes.
const queues = new Map();

async function reserve(source, delay, signal) {
  if (!queues.has(source)) queues.set(source, { tail: Promise.resolve(), last: 0, until: 0 });
  const queue = queues.get(source);
  const slot = queue.tail.then(async () => {
    signal?.throwIfAborted();
    const wait = Math.max(queue.last + delay, queue.until) - Date.now();
    if (wait > 0) await sleep(wait, signal);
    signal?.throwIfAborted();
    queue.last = Date.now();
    queue.until = queue.last + delay;
  });
  queue.tail = slot.catch(() => {});
  await slot;
}

export function parseRetryAfter(value) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

export function createHttpClient(config, logger, signal) {
  const { source, timeoutMs, retries, delayMs, userAgent, isConsentPage, domain } = config;

  async function request(url, { method = 'GET', headers, body, format = 'text', manualRedirect = false } = {}) {
    return withRetry(async (attempt) => {
      // Les liens de détail reçus du site doivent rester sur son domaine.
      const target = new URL(url);
      if (domain && (target.protocol !== 'https:' || target.port || target.username || target.password
          || ![domain, 'www.' + domain].includes(target.hostname))) {
        throw Object.assign(new Error('Lien externe refusé.'), { retryable: false });
      }
      await reserve(source, delayMs, signal);
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort, { once: true });
      const timeout = setTimeout(abort, timeoutMs);
      try {
        signal?.throwIfAborted();
        if (attempt > 1) logger.progress('Nouvelle tentative ' + attempt + ' : ' + url);
        const response = await fetch(url, {
          method, body, redirect: manualRedirect ? 'manual' : 'error',
          headers: { 'User-Agent': userAgent, ...headers }, signal: controller.signal,
        });
        if (manualRedirect && [301, 302, 303, 307, 308].includes(response.status) && response.headers.has('location')) {
          await response.body?.cancel().catch(() => {});
          return { location: response.headers.get('location') };
        }
        if (!response.ok) {
          const error = new Error(response.status === 403 && domain
            ? 'Accès refusé par ' + domain + ' (HTTP 403).'
            : 'HTTP ' + response.status + ' ' + response.statusText);
          error.status = response.status;
          error.retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
          await response.body?.cancel().catch(() => {});
          throw error;
        }
        if (format === 'json') return await response.json();
        const text = await response.text();
        if (format === 'html' && isConsentPage?.(text)) {
          const error = new Error('Page de consentement détectée sur ' + domain + '.');
          error.retryable = false;
          throw error;
        }
        return text;
      } catch (error) {
        // Une interruption volontaire ne doit jamais faire l’objet d’une nouvelle tentative.
        signal?.throwIfAborted();
        if (error.name === 'AbortError') {
          throw new Error('Délai dépassé après ' + timeoutMs + ' ms.', { cause: error });
        }
        throw error;
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
      }
    }, {
      attempts: retries, signal,
      shouldRetry: (error) => error.retryable !== false
        && (!error.status || error.status === 429 || error.status >= 500),
    });
  }

  async function getHtml(url, { onRedirect } = {}) {
    // Chaque redirection autorisée repasse par le contrôle de domaine et la file d’attente.
    for (let count = 0; ; count++) {
      const result = await request(url, {
        format: 'html', headers: { Accept: 'text/html', 'Accept-Language': 'de-DE' },
        manualRedirect: Boolean(onRedirect),
      });
      if (typeof result === 'string') return result;
      if (count >= 3) throw new Error('Trop de redirections pour cette recherche.');
      url = new URL(result.location, url).href;
      onRedirect(url);
    }
  }

  return {
    request,
    getJson: (url) => request(url, {
      format: 'json', headers: { 'X-API-Key': config.apiKey, Accept: 'application/json' },
    }),
    getHtml,
  };
}
