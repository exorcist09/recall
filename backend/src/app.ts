import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import type { PrismaClient } from '@prisma/client';
import type { BackendConfig } from './config.js';
import { createApiRouter } from './routes/api.js';
import { DocumentService } from './services/documentService.js';
import { SearchService } from './services/searchService.js';
import { SettingsService } from './services/settingsService.js';
import { RAGService } from './services/ragService.js';
import { ProcessorClient } from './services/processorClient.js';
import { JobQueue } from './services/jobQueue.js';

export interface RecallAppContext {
  app: Express;
  jobQueue: JobQueue;
  documents: DocumentService;
  search: SearchService;
  settings: SettingsService;
  rag: RAGService;
}

export function createApp(
  prisma: PrismaClient,
  config: BackendConfig,
  processorUrl = process.env.PROCESSOR_URL ?? 'http://127.0.0.1:47822'
): RecallAppContext {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  const processor = new ProcessorClient(processorUrl);
  const settings = new SettingsService(prisma, config.dataDir);
  const jobQueue = new JobQueue(prisma, config, processor, settings);
  const documents = new DocumentService(prisma, config, () => jobQueue.trigger());
  const search = new SearchService(prisma, processor);
  const rag = new RAGService(search, settings);

  app.use(
    '/api/v1',
    createApiRouter({
      prisma,
      config,
      documents,
      search,
      settings,
      rag,
      processor,
    })
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: message });
  });

  return { app, jobQueue, documents, search, settings, rag };
}
