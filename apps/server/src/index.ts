import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { prisma } from './database/prisma.js';
import { startOcrWorker } from './workers/ocr.worker.js';

const env = getEnv();
const app = createApp();

const shouldRunWorkerInProcess =
  process.env.RUN_WORKER_IN_PROCESS === 'true' ||
  (env.NODE_ENV === 'production' && process.env.RUN_WORKER_IN_PROCESS !== 'false');

const workerHandle = shouldRunWorkerInProcess ? startOcrWorker() : null;

const server = app.listen(env.PORT, () => {
  console.log(`[api] Recall API listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`[api] Received ${signal}, shutting down...`);
  server.close(async () => {
    await workerHandle?.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
