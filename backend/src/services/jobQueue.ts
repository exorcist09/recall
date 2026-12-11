import path from 'node:path';
import fs from 'node:fs';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { BackendConfig } from '../config.js';
import { chunkPageText } from './chunker.js';
import type { ProcessorClient } from './processorClient.js';
import type { SettingsService } from './settingsService.js';

export class JobQueue {
  private running = false;
  private timer: NodeJS.Timeout | null = null;
  private active = false;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: BackendConfig,
    private readonly processor: ProcessorClient,
    private readonly settingsService: SettingsService
  ) {}

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    // Recover any jobs left in "processing" state from an unexpected shutdown
    const stuckJobs = await this.prisma.processingJob.findMany({
      where: { status: 'processing' },
    });
    if (stuckJobs.length > 0) {
      await this.prisma.processingJob.updateMany({
        where: { status: 'processing' },
        data: { status: 'pending' },
      });
      await this.prisma.document.updateMany({
        where: { id: { in: stuckJobs.map((j) => j.documentId) } },
        data: { processingStatus: 'pending' },
      });
    }

    this.trigger();
    this.timer = setInterval(() => this.trigger(), 3000);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  trigger(): void {
    if (!this.running || this.active) return;
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.active || !this.running) return;
    this.active = true;

    try {
      while (this.running) {
        const job = await this.prisma.processingJob.findFirst({
          where: { status: 'pending' },
          orderBy: { createdAt: 'asc' },
        });
        if (!job) break;

        await this.executeJob(job.id, job.documentId);
      }
    } finally {
      this.active = false;
    }
  }

  private async executeJob(jobId: number, documentId: number): Promise<void> {
    await this.prisma.processingJob.update({
      where: { id: jobId },
      data: { status: 'processing', attempts: { increment: 1 }, errorMessage: null },
    });
    await this.prisma.document.update({
      where: { id: documentId },
      data: { processingStatus: 'processing', errorMessage: null },
    });

    try {
      const doc = await this.prisma.document.findUnique({ where: { id: documentId } });
      if (!doc) {
        throw new Error(`Document ${documentId} not found`);
      }

      const settings = await this.settingsService.getAll();
      const docPagesDir = path.join(this.config.pagesDir, String(doc.id));
      fs.mkdirSync(docPagesDir, { recursive: true });

      const isPdf = doc.fileType === 'pdf';
      const pageCount = isPdf
        ? (await this.processor.getPdfInfo(doc.storagePath)).page_count
        : 1;

      await this.prisma.document.update({
        where: { id: doc.id },
        data: { pageCount, pagesProcessed: 0 },
      });

      let lowConfidence = false;

      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const pageImagePath = path.join(docPagesDir, `page_${pageNumber}.png`);

        const pageResult = isPdf
          ? await this.processor.processPdfPage(doc.storagePath, pageNumber, pageImagePath)
          : await this.processor.processImage(doc.storagePath, pageImagePath);

        if (
          pageResult.ocr_status === 'completed' &&
          pageResult.ocr_confidence < 0.45 &&
          pageResult.text.trim().length > 0
        ) {
          lowConfidence = true;
        }

        const pageRecord = await this.prisma.page.upsert({
          where: { documentId_pageNumber: { documentId: doc.id, pageNumber } },
          create: {
            documentId: doc.id,
            pageNumber,
            extractedText: pageResult.text,
            pageImagePath,
            pageWidth: pageResult.width,
            pageHeight: pageResult.height,
            ocrStatus: pageResult.ocr_status,
            ocrConfidence: pageResult.ocr_confidence,
            ocrEngine: pageResult.ocr_engine,
          },
          update: {
            extractedText: pageResult.text,
            pageImagePath,
            pageWidth: pageResult.width,
            pageHeight: pageResult.height,
            ocrStatus: pageResult.ocr_status,
            ocrConfidence: pageResult.ocr_confidence,
            ocrEngine: pageResult.ocr_engine,
          },
        });

        // Replace existing chunks for this page idempotently
        await this.prisma.chunk.deleteMany({ where: { pageId: pageRecord.id } });

        const pageChunks = chunkPageText(
          pageResult.text,
          settings.chunk_size,
          settings.chunk_overlap,
          pageResult.blocks
        );

        if (pageChunks.length > 0) {
          const embeddings = await this.processor
            .embed(
              pageChunks.map((c) => c.text),
              false
            )
            .catch(() => [] as number[][]);

          for (let i = 0; i < pageChunks.length; i++) {
            const c = pageChunks[i];
            const created = await this.prisma.chunk.create({
              data: {
                documentId: doc.id,
                pageId: pageRecord.id,
                pageNumber,
                chunkText: c.text,
                chunkIndex: c.chunkIndex,
                ocrConfidence: pageResult.ocr_confidence,
                boundingBoxes: c.boundingBoxes as unknown as Prisma.InputJsonValue,
                sourceFile: doc.filename,
              },
            });

            const vec = embeddings[i];
            if (vec && vec.length > 0) {
              const vectorLiteral = `[${vec.join(',')}]`;
              await this.prisma.$executeRawUnsafe(
                `UPDATE chunks SET embedding = $1::vector WHERE id = $2`,
                vectorLiteral,
                created.id
              );
            }
          }
        }

        const progress = pageCount > 0 ? pageNumber / pageCount : 1;
        await this.prisma.document.update({
          where: { id: doc.id },
          data: { pagesProcessed: pageNumber },
        });
        await this.prisma.processingJob.update({
          where: { id: jobId },
          data: { progress },
        });
      }

      await this.prisma.document.update({
        where: { id: doc.id },
        data: {
          processingStatus: lowConfidence ? 'needs_attention' : 'completed',
          errorMessage: null,
        },
      });
      await this.prisma.processingJob.update({
        where: { id: jobId },
        data: { status: 'completed', progress: 1 },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.prisma.document
        .update({
          where: { id: documentId },
          data: { processingStatus: 'failed', errorMessage: msg },
        })
        .catch(() => {});
      await this.prisma.processingJob
        .update({
          where: { id: jobId },
          data: { status: 'failed', errorMessage: msg },
        })
        .catch(() => {});
    }
  }
}
