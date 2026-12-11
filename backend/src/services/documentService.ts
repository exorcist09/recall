import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { BackendConfig } from '../config.js';

const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg']);

function computeSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

function expandPaths(inputPaths: string[]): string[] {
  const result: string[] = [];
  const walk = (target: string) => {
    if (!fs.existsSync(target)) return;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) {
        walk(path.join(target, entry));
      }
    } else if (stat.isFile()) {
      const ext = path.extname(target).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        result.push(path.resolve(target));
      }
    }
  };
  for (const p of inputPaths) {
    walk(p);
  }
  return result;
}

export class DocumentService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: BackendConfig,
    private readonly onJobQueued?: () => void
  ) {}

  async importPaths(inputPaths: string[], collectionId?: number | null) {
    const files = expandPaths(inputPaths);
    const imported: unknown[] = [];
    const updated: unknown[] = [];
    const skippedDuplicates: string[] = [];
    const errors: Array<{ path: string; error: string }> = [];

    for (const filePath of files) {
      try {
        const ext = path.extname(filePath).toLowerCase();
        const fileType = ext === '.pdf' ? 'pdf' : ext.slice(1);
        const filename = path.basename(filePath);
        const stat = fs.statSync(filePath);
        const fileHash = computeSha256(filePath);

        const existingByHash = await this.prisma.document.findFirst({
          where: { fileHash },
        });
        if (existingByHash) {
          skippedDuplicates.push(filePath);
          continue;
        }

        const existingByPath = await this.prisma.document.findFirst({
          where: { originalPath: filePath },
        });

        const storageName = `${crypto.randomUUID()}${ext}`;
        const storagePath = path.join(this.config.documentsDir, storageName);
        fs.copyFileSync(filePath, storagePath);

        if (existingByPath) {
          if (fs.existsSync(existingByPath.storagePath)) {
            fs.rmSync(existingByPath.storagePath, { force: true });
          }
          const doc = await this.prisma.$transaction(async (tx) => {
            await tx.page.deleteMany({ where: { documentId: existingByPath.id } });
            const d = await tx.document.update({
              where: { id: existingByPath.id },
              data: {
                filename,
                storagePath,
                fileHash,
                fileType,
                fileSize: stat.size,
                pageCount: 0,
                pagesProcessed: 0,
                processingStatus: 'pending',
                errorMessage: null,
              },
            });
            await tx.processingJob.create({
              data: {
                documentId: d.id,
                jobType: 'reprocess',
                status: 'pending',
              },
            });
            return d;
          });
          updated.push(doc);
        } else {
          const doc = await this.prisma.$transaction(async (tx) => {
            const d = await tx.document.create({
              data: {
                filename,
                originalPath: filePath,
                storagePath,
                fileHash,
                fileType,
                fileSize: stat.size,
                collectionId: collectionId ?? null,
                processingStatus: 'pending',
              },
            });
            await tx.processingJob.create({
              data: {
                documentId: d.id,
                jobType: 'ingest',
                status: 'pending',
              },
            });
            return d;
          });
          imported.push(doc);
        }
      } catch (err) {
        errors.push({
          path: filePath,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (imported.length > 0 || updated.length > 0) {
      this.onJobQueued?.();
    }

    return {
      imported,
      updated,
      skipped_duplicates: skippedDuplicates,
      errors,
    };
  }

  async listDocuments(filters: {
    collectionId?: number;
    status?: string;
    fileType?: string;
    search?: string;
    sortBy?: 'importedAt' | 'updatedAt' | 'filename' | 'pageCount';
    sortDir?: 'asc' | 'desc';
  }) {
    const where: Record<string, unknown> = {};
    if (filters.collectionId !== undefined) where.collectionId = filters.collectionId;
    if (filters.status) where.processingStatus = filters.status;
    if (filters.fileType) where.fileType = filters.fileType;
    if (filters.search) {
      where.filename = { contains: filters.search, mode: 'insensitive' };
    }

    const orderByField = filters.sortBy ?? 'importedAt';
    const orderByDir = filters.sortDir ?? 'desc';

    return this.prisma.document.findMany({
      where,
      include: {
        collection: { select: { id: true, name: true } },
        tags: { include: { tag: true } },
      },
      orderBy: { [orderByField]: orderByDir },
    });
  }

  async getDocument(id: number, markOpened = false) {
    if (markOpened) {
      await this.prisma.document
        .update({
          where: { id },
          data: { lastOpenedAt: new Date() },
        })
        .catch(() => {});
    }
    return this.prisma.document.findUnique({
      where: { id },
      include: {
        collection: true,
        tags: { include: { tag: true } },
        pages: {
          orderBy: { pageNumber: 'asc' },
          select: {
            id: true,
            pageNumber: true,
            pageWidth: true,
            pageHeight: true,
            ocrStatus: true,
            ocrConfidence: true,
            ocrEngine: true,
            pageImagePath: true,
          },
        },
      },
    });
  }

  async getPage(documentId: number, pageNumber: number) {
    return this.prisma.page.findUnique({
      where: { documentId_pageNumber: { documentId, pageNumber } },
    });
  }

  async updateDocument(
    id: number,
    patch: { collectionId?: number | null; tags?: string[] }
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (patch.collectionId !== undefined) {
        await tx.document.update({
          where: { id },
          data: { collectionId: patch.collectionId },
        });
      }
      if (patch.tags !== undefined) {
        await tx.documentTag.deleteMany({ where: { documentId: id } });
        for (const rawName of patch.tags) {
          const name = rawName.trim().toLowerCase();
          if (!name) continue;
          const tag = await tx.tag.upsert({
            where: { name },
            create: { name },
            update: {},
          });
          await tx.documentTag.create({
            data: { documentId: id, tagId: tag.id },
          });
        }
      }
      return tx.document.findUnique({
        where: { id },
        include: { collection: true, tags: { include: { tag: true } } },
      });
    });
  }

  async reprocessDocument(id: number) {
    const doc = await this.prisma.$transaction(async (tx) => {
      await tx.page.deleteMany({ where: { documentId: id } });
      const updated = await tx.document.update({
        where: { id },
        data: {
          processingStatus: 'pending',
          pagesProcessed: 0,
          errorMessage: null,
        },
      });
      await tx.processingJob.create({
        data: { documentId: id, jobType: 'reprocess', status: 'pending' },
      });
      return updated;
    });
    this.onJobQueued?.();
    return doc;
  }

  async deleteDocument(id: number) {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) return false;
    await this.prisma.document.delete({ where: { id } });
    if (fs.existsSync(doc.storagePath)) {
      fs.rmSync(doc.storagePath, { force: true });
    }
    const pageDir = path.join(this.config.pagesDir, String(id));
    if (fs.existsSync(pageDir)) {
      fs.rmSync(pageDir, { recursive: true, force: true });
    }
    return true;
  }

  async getStats() {
    const [
      totalDocuments,
      processingCount,
      failedCount,
      totalPages,
      indexedPages,
      totalChunks,
    ] = await Promise.all([
      this.prisma.document.count(),
      this.prisma.document.count({
        where: { processingStatus: { in: ['pending', 'processing'] } },
      }),
      this.prisma.document.count({ where: { processingStatus: 'failed' } }),
      this.prisma.page.count(),
      this.prisma.page.count({ where: { extractedText: { not: '' } } }),
      this.prisma.chunk.count(),
    ]);

    return {
      total_documents: totalDocuments,
      total_pages: totalPages,
      indexed_pages: indexedPages,
      processing_count: processingCount,
      failed_count: failedCount,
      total_chunks: totalChunks,
    };
  }
}
