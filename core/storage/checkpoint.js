import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { writeJson } from './jsonWriter.js';
import { reference } from '../dedupe.js';

export const initialSearch = () => ({ results: [], total: null, nextPage: 1, complete: false });

async function readJournal(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

// Seule la dernière ligne incomplète peut être ignorée après une interruption.
function replay(content, apply) {
  let valid = '';
  const lines = content.split('\n');
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch (error) {
      if (index === lines.length - 1) break;
      throw new Error('Journal invalide à la ligne ' + (index + 1), { cause: error });
    }
    apply(event);
    valid += line + '\n';
  }
  return valid;
}

export async function createCheckpoint(paths, sourceUrl, resume, {
  key = reference, source, fromCheckpoint,
} = {}) {
  const metadata = resume
    ? JSON.parse(await readFile(fromCheckpoint ?? paths.checkpoint, 'utf8'))
    : { version: 2, source, sourceUrl, search: initialSearch() };
  if (metadata.sourceUrl !== sourceUrl || (metadata.source && metadata.source !== source)) {
    throw new Error('Le checkpoint appartient à une autre recherche.');
  }
  const offers = new Map();
  const failures = new Map();
  const content = resume
    ? await readJournal(fromCheckpoint ? fromCheckpoint + 'l' : paths.events)
    : '';
  const valid = replay(content, (event) => {
    if (event.status === 'success') {
      const id = key(event.offer);
      offers.set(id, event.offer);
      failures.delete(id);
    } else if (event.status === 'failure' && !offers.has(event.refnr)) {
      failures.set(event.refnr, event.error);
    }
  });

  metadata.search ??= initialSearch();
  if (!resume || fromCheckpoint) {
    await writeJson(paths.checkpoint, { ...metadata, version: 2, source });
  }
  if (!resume || fromCheckpoint || valid !== content) {
    await writeFile(paths.events, valid, 'utf8');
  }

  // Les écritures des travailleurs sont ordonnées avant la mise à jour du cache.
  let queue = Promise.resolve();
  function append(event) {
    queue = queue.then(() => appendFile(paths.events, JSON.stringify(event) + '\n', 'utf8'));
    return queue;
  }
  return {
    offers, failures, search: metadata.search,
    async saveSearch(search) {
      metadata.search = search;
      metadata.version = 2;
      metadata.source = source;
      await writeJson(paths.checkpoint, metadata);
      this.search = search;
    },
    async recordSuccess(offer) {
      const id = key(offer);
      await append({ status: 'success', refnr: offer.refnr, offer });
      offers.set(id, offer);
      failures.delete(id);
    },
    async recordFailure(id, error) {
      await append({ status: 'failure', refnr: id, error });
      if (!offers.has(id)) failures.set(id, error);
    },
    close: () => queue,
  };
}
