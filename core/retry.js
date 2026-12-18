import { sleep } from './sleep.js';

export async function withRetry(operation, { signal, attempts = 4, baseDelayMs = 500, shouldRetry = () => false }) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      signal?.throwIfAborted();
      return await operation(attempt);
    } catch (error) {
      signal?.throwIfAborted();
      lastError = error;
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      const exponentialDelay = baseDelayMs * (2 ** (attempt - 1));
      const delayMs = Math.max(error.retryAfterMs || 0, exponentialDelay);
      await sleep(delayMs, signal);
    }
  }
  throw lastError;
}
