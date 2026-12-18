import express from 'express';
import { JobManager } from './jobManager.js';
import { scrapers } from '../scrapers/index.js';
import { exportRows } from './exporters/index.js';
import { results } from './results.js';
import { problem } from './validation.js';

export function createApp(manager = new JobManager()) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const host = req.headers.host;
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
        || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return res.sendStatus(403);
    }
    next();
  });
  const api = express.Router();
  app.use('/api', api);
  api.use(express.json({ limit: '32kb' }));
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && !req.is('application/json')) throw problem(415, 'Corps JSON requis.');
    next();
  });
  api.get('/sites', (req, res) => res.json(scrapers));
  api.get('/jobs', async (req, res) => res.json(await manager.list()));
  api.post('/jobs', async (req, res) => res.status(202).json(await manager.start(req.body)));
  api.get('/jobs/:id', async (req, res) => res.json(await manager.get(req.params.id)));
  api.get('/jobs/:id/logs', async (req, res) => res.json(await manager.logs(req.params.id)));
  api.post('/jobs/:id/resume', async (req, res) => res.status(202).json(await manager.resume(req.params.id, req.body)));
  for (const action of ['stop', 'pause']) {
    api.post('/jobs/:id/' + action, async (req, res) => {
      res.json(await manager.interrupt(req.params.id, action === 'pause'));
    });
  }

  // Un flux par navigateur, partagé entre toutes les collectes.
  api.get('/events', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
    res.flushHeaders();
    res.write('retry: 2500\n\n');
    const send = (payload) => {
      if (res.writableLength > 1024 * 1024) return res.end();
      res.write('data: ' + JSON.stringify(payload) + '\n\n');
    };
    const timer = setInterval(() => res.write(': ping\n\n'), 15000);
    manager.on('update', send);
    res.on('close', () => { clearInterval(timer); manager.off('update', send); });
  });
  api.get(['/results', '/jobs/:id/results'], async (req, res) => {
    const { rows, unavailable } = await results(manager, req.query, req.params.id);
    const limit = Math.max(1, Math.min(200, Number.parseInt(req.query.limit, 10) || 25));
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const offset = (page - 1) * limit;
    res.json({ total: rows.length, page, limit, unavailable, rows: rows.slice(offset, offset + limit) });
  });
  api.get(['/export/:format', '/jobs/:id/export/:format'], async (req, res) => {
    const { rows, unavailable } = await results(manager, req.query, req.params.id);
    if (unavailable.length) throw problem(409, 'Certaines collectes sont illisibles. Sélectionnez une collecte disponible.');
    const { format } = req.params;
    const { mime, content } = exportRows(rows, format);
    const filename = 'offres-' + (req.params.id ?? 'toutes') + '-' + new Date().toISOString().slice(0, 10);
    res.attachment(filename + '.' + format).type(mime).send(content);
  });
  api.use((req, res) => res.status(404).json({ error: 'Route inconnue.' }));
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 ? 'Erreur interne de la collecte.' : error.message });
  });
  return app;
}
