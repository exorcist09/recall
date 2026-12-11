import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from './config.js';
import { ensurePgExtensionsAndIndexes, getPrisma } from './db/prisma.js';
import { createApp } from './app.js';

const envPath = path.resolve('.env');
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

async function main() {
  const config = resolveConfig();
  const prisma = getPrisma();

  try {
    await prisma.$connect();
    await ensurePgExtensionsAndIndexes(prisma);
  } catch (err) {
    console.error('[Recall Backend] PostgreSQL connection/setup failed:', err);
    console.error(
      '[Recall Backend] Ensure PostgreSQL with pgvector is running (e.g. `docker compose up -d`) and DATABASE_URL is configured.'
    );
    process.exit(1);
  }

  const { app, jobQueue } = createApp(prisma, config);
  await jobQueue.start();

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[Recall Backend] Listening on http://${config.host}:${config.port}/api/v1`
    );
  });

  const shutdown = async () => {
    jobQueue.stop();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
