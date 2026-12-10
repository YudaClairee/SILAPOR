// `pnpm --filter @silapor/web run start` — production entry for VPS and
// single-container PaaS (Render/Koyeb). Requires `pnpm --filter @silapor/web run build` first.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  isInlineWorkerEnabled,
  startInlineWorker,
  type InlineWorkerHandle,
} from '../src/server/inline-worker';
import { createProductionServer } from '../src/server/production-server';

const port = Number.parseInt(process.env['PORT'] ?? '3000', 10) || 3000;
const hostname = process.env['HOST'] ?? '127.0.0.1';
const clientDir = resolve(import.meta.dirname, '../dist/client');
const serverEntry = resolve(import.meta.dirname, '../dist/server/server.js');

const mod = (await import(pathToFileURL(serverEntry).href)) as {
  default: { fetch: (request: Request) => Response | Promise<Response> };
};

const server = createProductionServer({
  fetch: (request) => mod.default.fetch(request),
  clientDir,
  port,
  hostname,
});

await server.ready();
console.log(`[silapor-web] listening on ${server.url ?? `${hostname}:${port}`}`);

let inlineWorker: InlineWorkerHandle | null = null;
if (isInlineWorkerEnabled()) {
  inlineWorker = await startInlineWorker();
  console.log('[silapor-web] inline worker enabled');
}

const shutdown = (): void => {
  void Promise.allSettled([
    inlineWorker !== null ? inlineWorker.stop() : Promise.resolve(),
    server.close(),
  ]).then(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
