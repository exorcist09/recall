import path from 'node:path';
import fs from 'node:fs';

export interface BackendConfig {
  port: number;
  host: string;
  dataDir: string;
  documentsDir: string;
  pagesDir: string;
  logsDir: string;
  modelsDir: string;
  pgDataDir: string;
  databaseUrl?: string;
  vectorIndexPath: string;
  vectorMetaPath: string;
}

export function resolveConfig(overrides?: Partial<BackendConfig>): BackendConfig {
  const dataDir = path.resolve(
    overrides?.dataDir ?? process.env.RECALL_DATA_DIR ?? path.join(process.cwd(), 'data')
  );
  const documentsDir = path.join(dataDir, 'documents');
  const pagesDir = path.join(dataDir, 'pages');
  const logsDir = path.join(dataDir, 'logs');
  const modelsDir = path.join(dataDir, 'models');
  const pgDataDir = overrides?.pgDataDir ?? path.join(dataDir, 'pgdata');

  for (const dir of [dataDir, documentsDir, pagesDir, logsDir, modelsDir, pgDataDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return {
    port: overrides?.port ?? Number(process.env.RECALL_PORT ?? 47821),
    host: overrides?.host ?? process.env.RECALL_HOST ?? '127.0.0.1',
    dataDir,
    documentsDir,
    pagesDir,
    logsDir,
    modelsDir,
    pgDataDir,
    databaseUrl: overrides?.databaseUrl ?? process.env.DATABASE_URL,
    vectorIndexPath: overrides?.vectorIndexPath ?? path.join(dataDir, 'vectors.bin'),
    vectorMetaPath: overrides?.vectorMetaPath ?? path.join(dataDir, 'vectors.meta.json'),
  };
}
