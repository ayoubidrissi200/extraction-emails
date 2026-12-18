import { EventEmitter } from 'node:events';
import { appendFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { getScraper } from '../scrapers/index.js';
import { writeJson } from '../core/storage/jsonWriter.js';
import { checkId, problem, validate } from './validation.js';

const now = () => new Date().toISOString();

async function isLocked(dir) {
  try {
    const pid = Number(await readFile(path.join(dir, 'active.lock'), 'utf8'));
    if (!Number.isInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

export class JobManager extends EventEmitter {
  constructor(root = 'runs') {
    super();
    this.root = path.resolve(root);
    this.active = new Map();
    this.setMaxListeners(0);
  }

  directory(id) {
    return path.join(this.root, checkId(id));
  }

  async get(id) {
    const dir = this.directory(id);
    const live = this.active.get(id);
    if (live) return live.job;
    try {
      const job = JSON.parse(await readFile(path.join(dir, 'job.json'), 'utf8'));
      if (job.id !== id) throw problem(404, 'Collecte introuvable.');
      if (job.state === 'running') {
        if (await isLocked(dir)) job.external = true;
        else job.state = 'stopped';
      }
      return this.active.get(id)?.job ?? job;
    } catch (error) {
      if (error.code === 'ENOENT') throw problem(404, 'Collecte introuvable.');
      throw error;
    }
  }

  async list() {
    let entries;
    try {
      entries = await readdir(this.root, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    // Un ancien dossier incomplet ne doit pas bloquer la lecture de l’historique.
    const jobs = await Promise.allSettled(entries.filter((e) => e.isDirectory()).map((e) => this.get(e.name)));
    return jobs.filter((r) => r.status === 'fulfilled').map((r) => r.value)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async logs(id) {
    await this.get(id);
    const file = path.join(this.directory(id), 'logs.jsonl');
    try {
      const text = await readFile(file, 'utf8');
      return text.trim().split('\n').slice(-300).flatMap((line) => {
        try { return [JSON.parse(line)]; } catch { return []; }
      });
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async start(input) {
    return this.launch(await validate(input));
  }

  async resume(id, overrides = {}) {
    const job = await this.get(id);
    if (job.state === 'running' || this.active.has(id)) throw problem(409, 'Collecte déjà en cours.');
    const scraper = getScraper(job.source);
    const options = {};
    for (const key of ['max', 'delay', 'concurrency', 'requireEmail', ...scraper.options]) {
      if (job.settings[key] !== undefined) options[key] = job.settings[key];
    }
    if (overrides.max === null) delete options.max;
    else if (overrides.max !== undefined) options.max = overrides.max;
    if (overrides.nextActionId) options.nextActionId = overrides.nextActionId;
    const input = await validate({ site: job.source, url: job.url, options });
    return this.launch({ ...input, id, createdAt: job.createdAt });
  }

  // La première notification confirme que le moteur a verrouillé le bon dossier.
  launch(input) {
    const { source, url, settings } = input;
    const controller = new AbortController();
    const entry = { controller, writes: Promise.resolve() };
    const options = { ...settings, runsDir: this.root, jobId: input.id };
    return new Promise((resolve, reject) => {
      const onProgress = (event) => {
        const { jobId: id, type, message, json, checkpoint, legacyPath, ...stats } = event;
        const updatedAt = now();
        const state = type === 'done' ? 'completed'
          : ['failed', 'stopped', 'paused'].includes(type) ? type : 'running';
        const job = {
          id, source, url, settings, stats, state, updatedAt,
          createdAt: entry.job?.createdAt ?? input.createdAt ?? updatedAt,
          error: state === 'failed' ? message : undefined,
        };
        entry.job = job;
        this.active.set(id, entry);
        const log = { time: updatedAt, type, message };
        const file = path.join(this.directory(id), 'logs.jsonl');
        entry.writes = entry.writes.then(() => appendFile(file, JSON.stringify(log) + '\n'))
          .catch((error) => console.error('Journal inaccessible', error.message));
        if (state === 'running') {
          this.emit('update', { job, log });
          resolve(job);
        } else entry.lastLog = log;
      };
      entry.finished = getScraper(source).run({ url, options, signal: controller.signal, onProgress })
        .catch((error) => {
          if (!entry.job) reject(problem(409, error.message));
          else if (!controller.signal.aborted) reject(problem(500, error.message));
        })
        .finally(async () => {
          if (!entry.job) return;
          await entry.writes;
          this.active.delete(entry.job.id);
          this.emit('update', { job: entry.job, log: entry.lastLog });
        });
    });
  }

  async interrupt(id, pause) {
    const job = await this.get(id);
    const entry = this.active.get(id);
    if (!entry && !pause && job.state === 'paused') {
      const next = { ...job, state: 'stopped', updatedAt: now() };
      await writeJson(path.join(this.directory(id), 'job.json'), next);
      this.emit('update', { job: next });
      return next;
    }
    if (!entry || entry.controller.signal.aborted) throw problem(409, 'Collecte inactive.');
    const reason = new Error(pause ? 'Collecte en pause.' : 'Collecte arrêtée.');
    reason.name = pause ? 'PauseError' : 'AbortError';
    entry.controller.abort(reason);
    await entry.finished;
    return this.get(id);
  }

  async shutdown() {
    await Promise.allSettled([...this.active.keys()].map((id) => this.interrupt(id, true)));
  }
}
