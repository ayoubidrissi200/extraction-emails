import { setTimeout } from 'node:timers/promises';

export function sleep(ms, signal) {
  return setTimeout(ms, undefined, { signal });
}
