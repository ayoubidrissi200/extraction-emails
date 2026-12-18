import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { writeJson } from './jsonWriter.js';

export function fileStem(prefix, query, date = new Date()) {
  const slug = (query || 'offres').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'offres';
  return prefix + slug + '_' + date.toISOString().slice(0, 10);
}

async function findJob(root, source, url, options) {
  const jobs = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || (options.jobId && entry.name !== options.jobId)) continue;
    let job;
    try {
      job = JSON.parse(await readFile(path.join(root, entry.name, 'job.json'), 'utf8'));
    } catch (error) {
      if (!options.jobId && (error.code === 'ENOENT' || error instanceof SyntaxError)) continue;
      throw error;
    }
    if (entry.name === job.id && job.source === source && job.url === url
        && JSON.stringify(job.variants) === JSON.stringify(options.variants ?? [])) jobs.push(job);
  }
  jobs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!jobs.length) throw new Error('Aucune collecte compatible à reprendre pour ce site, cette URL et ces variantes.');
  return jobs[0];
}

// Un seul processus peut reprendre une collecte donnée. Après un arrêt brutal,
// un verrou orphelin peut être récupéré si son processus n’existe plus.
async function lockJob(file) {
  try {
    await writeFile(file, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(await readFile(file, 'utf8'));
    if (Number.isSafeInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); } catch (check) {
        if (check.code === 'ESRCH') {
          await unlink(file);
          await writeFile(file, String(process.pid), { flag: 'wx' });
          return;
        }
      }
    }
    throw new Error('Cette collecte est déjà en cours.');
  }
}

export async function openJob(source, url, options) {
  const root = path.resolve(options.runsDir ?? 'runs');
  await mkdir(root, { recursive: true });
  const resume = options.resume && !options.fromCheckpoint;
  const job = resume ? await findJob(root, source, url, options) : {
    id: randomUUID(), source, url, variants: options.variants ?? [],
    createdAt: new Date().toISOString(),
  };
  const dir = path.join(root, job.id);
  if (!resume) await mkdir(dir);
  const lock = path.join(dir, 'active.lock');
  await lockJob(lock);
  const paths = {
    checkpoint: path.join(dir, 'checkpoint.json'),
    events: path.join(dir, 'events.jsonl'),
    json: path.join(dir, 'results.json'),
  };
  return {
    id: job.id, dir, paths,
    async update(state, stats, error) {
      const settings = { ...options };
      for (const key of ['runsDir', 'fromCheckpoint', 'outDir', 'nextActionId']) delete settings[key];
      await writeJson(path.join(dir, 'job.json'), {
        ...job, settings, state, stats, error, updatedAt: new Date().toISOString(),
      });
    },
    close: () => unlink(lock),
  };
}
