import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp } from './app.js';
import { JobManager } from './jobManager.js';
import { loadEnvFile } from '../core/config.js';

await loadEnvFile();
const manager = new JobManager();
const app = createApp(manager);
const server = createServer(app);
const port = Number(process.env.PORT ?? 5173);
let vite;
if (process.argv.includes('--dev')) {
  const { createServer: createVite } = await import('vite');
  vite = await createVite({
    configFile: fileURLToPath(new URL('../ui/vite.config.js', import.meta.url)),
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(fileURLToPath(new URL('../ui/dist', import.meta.url))));
}
server.listen(port, '127.0.0.1', () => console.log('Extraction Email   http://127.0.0.1:' + port));

async function close() {
  server.close();
  await manager.shutdown();
  await vite?.close();
  server.closeAllConnections?.();
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
