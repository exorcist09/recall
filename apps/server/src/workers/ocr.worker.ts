import crypto from 'node:crypto';
import { Worker } from 'bullmq';
import { getEnv } from '../config/env.js';
import { prisma } from '../database/prisma.js';
import { createOcrProvider, type OcrProvider } from '../modules/ocr/ocr.provider.js';
import { processPdfBuffer } from '../modules/ocr/pdfProcessor.js';
import { OCR_QUEUE_NAME, getRedisConnectionOptions, type OcrJobPayload } from '../queues/ocr.queue.js';
import { EMBEDDING_DIMENSIONS, aiProvider } from '../services/aiProvider.js';
import { splitPageTextIntoChunks } from '../services/chunking.service.js';
import { storageService } from '../storage/supabaseStorage.js';

function formatVectorLiteral(vec: number[]): string {
  if (vec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dim embedding, received ${vec.length}`);
  }
  const safeNums = vec.map((v) => (Number.isFinite(v) ? v : 0));
  return `[${safeNums.join(',')}]`;
}

export async function handleOcrJob(
  payload: OcrJobPayload,
  ocrProvider: OcrProvider,
): Promise<void> {
  const { documentId, userId, storageKey } = payload;

  await prisma.document.update({
    where: { id: documentId },
    data: { status: 'PROCESSING', errorMessage: null },
  });

  try {
    const pdfBuffer = await storageService.downloadBuffer(storageKey);
    const { pageCount, pages } = await processPdfBuffer(pdfBuffer, ocrProvider);

    // Clear previous OCR pages and chunks when reprocessing
    await prisma.$transaction([
      prisma.documentPage.deleteMany({ where: { documentId } }),
      prisma.documentChunk.deleteMany({ where: { documentId } }),
    ]);

    const allChunks = [];

    for (const page of pages) {
      const previewKey = storageService.pagePreviewKey(userId, documentId, page.pageNumber);
      await storageService.uploadBuffer(previewKey, page.previewWebp, 'image/webp');

      const createdPage = await prisma.documentPage.create({
        data: {
          documentId,
          userId,
          pageNumber: page.pageNumber,
          previewKey,
          width: page.width,
          height: page.height,
          ocrText: page.text,
          ocrConfidence: page.confidence,
        },
      });

      if (page.blocks.length > 0) {
        await prisma.oCRBlock.createMany({
          data: page.blocks.map((b, idx) => ({
            pageId: createdPage.id,
            text: b.text,
            confidence: b.confidence,
            bboxX: b.bboxX,
            bboxY: b.bboxY,
            bboxWidth: b.bboxWidth,
            bboxHeight: b.bboxHeight,
            blockOrder: idx,
          })),
        });
      }

      const pageChunks = await splitPageTextIntoChunks(page.pageNumber, page.text);
      allChunks.push(...pageChunks);
    }

    let embeddings: number[][] = [];
    if (allChunks.length > 0 && aiProvider.isConfigured()) {
      embeddings = await aiProvider.embedTexts(allChunks.map((c) => c.content));
    } else if (allChunks.length > 0) {
      console.warn(`[worker] GEMINI_API_KEY missing; skipping embeddings for ${documentId}`);
    }

    for (let i = 0; i < allChunks.length; i += 1) {
      const chunk = allChunks[i]!;
      const chunkId = `chk_${crypto.randomBytes(10).toString('hex')}`;
      const vec = embeddings[i];

      if (vec) {
        const vectorSql = formatVectorLiteral(vec);
        await prisma.$executeRaw`
          INSERT INTO "DocumentChunk" ("id", "documentId", "userId", "pageNumber", "chunkIndex", "content", "tokenCount", "embedding")
          VALUES (${chunkId}, ${documentId}, ${userId}, ${chunk.pageNumber}, ${chunk.chunkIndex}, ${chunk.content}, ${chunk.tokenCount}, ${vectorSql}::vector)
        `;
      } else {
        await prisma.documentChunk.create({
          data: {
            id: chunkId,
            documentId,
            userId,
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            tokenCount: chunk.tokenCount,
          },
        });
      }
    }

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'COMPLETED',
        pageCount,
        processedAt: new Date(),
        errorMessage: null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 500) : 'OCR processing failed';
    await prisma.document
      .update({
        where: { id: documentId },
        data: { status: 'FAILED', errorMessage: message },
      })
      .catch(() => undefined);
    throw err;
  }
}

export function startOcrWorker(): { close: () => Promise<void> } {
  const env = getEnv();
  const ocrProvider = createOcrProvider();

  const worker = new Worker<OcrJobPayload>(
    OCR_QUEUE_NAME,
    async (job) => {
      console.log(`[worker] Processing document ${job.data.documentId} (job ${job.id})`);
      await handleOcrJob(job.data, ocrProvider);
      console.log(`[worker] Completed document ${job.data.documentId}`);
    },
    {
      connection: getRedisConnectionOptions(),
      concurrency: env.OCR_CONCURRENCY,
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`[worker] Job ${job?.id ?? 'unknown'} failed:`, err.message);
  });

  console.log(`[worker] Recall OCR worker listening on queue "${OCR_QUEUE_NAME}"`);

  return {
    close: async () => {
      await worker.close();
      await ocrProvider.dispose?.();
    },
  };
}

const isDirectEntry =
  process.argv[1] &&
  (process.argv[1].endsWith('ocr.worker.ts') || process.argv[1].endsWith('ocr.worker.js'));

if (isDirectEntry) {
  const handle = startOcrWorker();

  const shutdown = async (signal: string) => {
    console.log(`[worker] Received ${signal}, shutting down...`);
    await handle.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
