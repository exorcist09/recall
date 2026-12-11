import { Queue } from 'bullmq';
import { resolveRedisUrl } from '../config/env.js';

export const OCR_QUEUE_NAME = 'recall-ocr';

export interface OcrJobPayload {
  documentId: string;
  userId: string;
  storageKey: string;
}

let ocrQueue: Queue<OcrJobPayload> | null = null;

export function getRedisConnectionOptions() {
  const url = new URL(resolveRedisUrl());
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null as null,
  };
}

export function getOcrQueue(): Queue<OcrJobPayload> {
  if (!ocrQueue) {
    ocrQueue = new Queue<OcrJobPayload>(OCR_QUEUE_NAME, {
      connection: getRedisConnectionOptions(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return ocrQueue;
}

export async function enqueueOcrJob(payload: OcrJobPayload): Promise<string> {
  const queue = getOcrQueue();
  const job = await queue.add('process-pdf', payload, {
    jobId: `doc-${payload.documentId}-${Date.now()}`,
  });
  return job.id ?? payload.documentId;
}
