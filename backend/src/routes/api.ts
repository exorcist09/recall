import fs from 'node:fs';
import path from 'node:path';
import express, { type Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import type { BackendConfig } from '../config.js';
import type { DocumentService } from '../services/documentService.js';
import type { SearchService } from '../services/searchService.js';
import type { SettingsService } from '../services/settingsService.js';
import type { RAGService } from '../services/ragService.js';
import type { ProcessorClient } from '../services/processorClient.js';

export interface ApiDeps {
  prisma: PrismaClient;
  config: BackendConfig;
  documents: DocumentService;
  search: SearchService;
  settings: SettingsService;
  rag: RAGService;
  processor: ProcessorClient;
}

export function createApiRouter(deps: ApiDeps): Router {
  const router = express.Router();

  const uploadDir = path.join(deps.config.dataDir, 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const upload = multer({ dest: uploadDir });

  router.get('/health', async (_req, res) => {
    let processorHealth: Record<string, unknown> = { status: 'unreachable' };
    try {
      processorHealth = await deps.processor.health();
    } catch (err) {
      processorHealth = {
        status: 'unreachable',
        error: err instanceof Error ? err.message : String(err),
      };
    }

    let dbReady = false;
    let vectorCount = 0;
    try {
      await deps.prisma.$queryRaw`SELECT 1`;
      dbReady = true;
      const countRes = await deps.prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) AS count FROM chunks WHERE embedding IS NOT NULL
      `;
      vectorCount = Number(countRes[0]?.count ?? 0);
    } catch {
      dbReady = false;
    }

    res.json({
      status: dbReady ? 'ok' : 'degraded',
      version: '0.1.0',
      db_ready: dbReady,
      vector_count: vectorCount,
      processor: processorHealth,
    });
  });

  router.get('/stats', async (_req, res, next) => {
    try {
      const stats = await deps.documents.getStats();
      res.json(stats);
    } catch (err) {
      next(err);
    }
  });

  // Documents
  const importJsonSchema = z.object({
    paths: z.array(z.string().min(1)).min(1),
    collection_id: z.number().int().positive().nullable().optional(),
  });

  router.post('/documents/import', upload.array('files'), async (req, res, next) => {
    try {
      const uploadedFiles = req.files as Express.Multer.File[] | undefined;
      if (uploadedFiles && uploadedFiles.length > 0) {
        const tempPaths: string[] = [];
        for (const f of uploadedFiles) {
          const target = path.join(uploadDir, f.originalname);
          fs.renameSync(f.path, target);
          tempPaths.push(target);
        }
        const collectionId = req.body.collection_id ? Number(req.body.collection_id) : null;
        const result = await deps.documents.importPaths(tempPaths, collectionId);
        for (const p of tempPaths) {
          fs.rmSync(p, { force: true });
        }
        return res.json(result);
      }

      const parsed = importJsonSchema.parse(req.body);
      const result = await deps.documents.importPaths(parsed.paths, parsed.collection_id);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/documents', async (req, res, next) => {
    try {
      const docs = await deps.documents.listDocuments({
        collectionId: req.query.collection_id ? Number(req.query.collection_id) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        fileType: req.query.file_type ? String(req.query.file_type) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
        sortBy: req.query.sort_by as
          | 'importedAt'
          | 'updatedAt'
          | 'filename'
          | 'pageCount'
          | undefined,
        sortDir: req.query.sort_dir as 'asc' | 'desc' | undefined,
      });
      res.json({ documents: docs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const doc = await deps.documents.getDocument(id, req.query.open === 'true');
      if (!doc) return res.status(404).json({ error: 'Document not found' });
      return res.json(doc);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/documents/:id/file', async (req, res, next) => {
    try {
      const doc = await deps.documents.getDocument(Number(req.params.id));
      if (!doc || !fs.existsSync(doc.storagePath)) {
        return res.status(404).json({ error: 'File not found' });
      }
      return res.sendFile(path.resolve(doc.storagePath));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/documents/:id/pages/:pageNumber', async (req, res, next) => {
    try {
      const page = await deps.documents.getPage(
        Number(req.params.id),
        Number(req.params.pageNumber)
      );
      if (!page) return res.status(404).json({ error: 'Page not found' });
      return res.json(page);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/documents/:id/pages/:pageNumber/image', async (req, res, next) => {
    try {
      const page = await deps.documents.getPage(
        Number(req.params.id),
        Number(req.params.pageNumber)
      );
      if (!page || !page.pageImagePath || !fs.existsSync(page.pageImagePath)) {
        return res.status(404).json({ error: 'Page image not found' });
      }
      return res.sendFile(path.resolve(page.pageImagePath));
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/documents/:id', async (req, res, next) => {
    try {
      const schema = z.object({
        collection_id: z.number().int().positive().nullable().optional(),
        tags: z.array(z.string()).optional(),
      });
      const parsed = schema.parse(req.body);
      const updated = await deps.documents.updateDocument(Number(req.params.id), {
        collectionId: parsed.collection_id,
        tags: parsed.tags,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/reprocess', async (req, res, next) => {
    try {
      const updated = await deps.documents.reprocessDocument(Number(req.params.id));
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id', async (req, res, next) => {
    try {
      const ok = await deps.documents.deleteDocument(Number(req.params.id));
      if (!ok) return res.status(404).json({ error: 'Document not found' });
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  // Search
  const searchSchema = z.object({
    query: z.string(),
    mode: z.enum(['keyword', 'semantic', 'hybrid']).default('hybrid'),
    limit: z.number().int().min(1).max(100).default(20),
    filters: z
      .object({
        collection_id: z.number().int().positive().optional(),
        file_type: z.string().optional(),
        document_id: z.number().int().positive().optional(),
        status: z
          .enum(['pending', 'processing', 'completed', 'failed', 'needs_attention'])
          .optional(),
        date_from: z.string().optional(),
        date_to: z.string().optional(),
      })
      .optional(),
  });

  router.post('/search', async (req, res, next) => {
    try {
      const parsed = searchSchema.parse(req.body);
      const results = await deps.search.search(
        parsed.query,
        parsed.mode,
        parsed.limit,
        parsed.filters ?? {}
      );
      res.json({
        query: parsed.query,
        mode: parsed.mode,
        total: results.length,
        results,
      });
    } catch (err) {
      next(err);
    }
  });

  // Collections & Tags
  router.get('/collections', async (_req, res, next) => {
    try {
      const collections = await deps.prisma.collection.findMany({
        include: { _count: { select: { documents: true } } },
        orderBy: { name: 'asc' },
      });
      res.json({
        collections: collections.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          created_at: c.createdAt,
          document_count: c._count.documents,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/collections', async (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(1).max(120),
        description: z.string().max(500).optional(),
      });
      const parsed = schema.parse(req.body);
      const created = await deps.prisma.collection.create({
        data: { name: parsed.name, description: parsed.description ?? '' },
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/collections/:id', async (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(1).max(120).optional(),
        description: z.string().max(500).optional(),
      });
      const parsed = schema.parse(req.body);
      const updated = await deps.prisma.collection.update({
        where: { id: Number(req.params.id) },
        data: parsed,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/collections/:id', async (req, res, next) => {
    try {
      await deps.prisma.collection.delete({ where: { id: Number(req.params.id) } });
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tags', async (_req, res, next) => {
    try {
      const tags = await deps.prisma.tag.findMany({ orderBy: { name: 'asc' } });
      res.json({ tags });
    } catch (err) {
      next(err);
    }
  });

  // AI Assistant
  router.get('/assistant/status', async (_req, res, next) => {
    try {
      const status = await deps.rag.status();
      res.json(status);
    } catch (err) {
      next(err);
    }
  });

  router.post('/assistant/query', async (req, res, next) => {
    try {
      const schema = z.object({
        question: z.string().trim().min(1),
        history: z
          .array(
            z.object({
              role: z.enum(['user', 'assistant']),
              content: z.string(),
            })
          )
          .optional(),
        collection_id: z.number().int().positive().optional(),
        top_k: z.number().int().min(1).max(20).optional(),
      });
      const parsed = schema.parse(req.body);
      const response = await deps.rag.query(
        parsed.question,
        parsed.history ?? [],
        parsed.collection_id,
        parsed.top_k ?? 8
      );
      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  // Settings
  router.get('/settings', async (_req, res, next) => {
    try {
      const settings = await deps.settings.getAll(false);
      res.json(settings);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', async (req, res, next) => {
    try {
      const updated = await deps.settings.update(req.body);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/settings/reindex', async (_req, res, next) => {
    try {
      const docs = await deps.prisma.document.findMany({ select: { id: true } });
      for (const doc of docs) {
        await deps.documents.reprocessDocument(doc.id);
      }
      res.json({ queued: docs.length });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
