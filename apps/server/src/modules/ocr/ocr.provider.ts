import { createWorker, type Worker } from 'tesseract.js';

export interface OcrBlockResult {
  text: string;
  confidence: number | null;
  bboxX: number | null;
  bboxY: number | null;
  bboxWidth: number | null;
  bboxHeight: number | null;
}

export interface OcrPageResult {
  text: string;
  confidence: number;
  blocks: OcrBlockResult[];
}

export interface OcrProvider {
  readonly name: string;
  recognize(imageBuffer: Buffer): Promise<OcrPageResult>;
  dispose?(): Promise<void>;
}

export class TesseractOcrProvider implements OcrProvider {
  readonly name = 'tesseract';
  private workerPromise: Promise<Worker> | null = null;

  private getWorker(): Promise<Worker> {
    if (!this.workerPromise) {
      this.workerPromise = createWorker('eng');
    }
    return this.workerPromise;
  }

  async recognize(imageBuffer: Buffer): Promise<OcrPageResult> {
    const worker = await this.getWorker();
    const { data } = await worker.recognize(imageBuffer, {}, { blocks: true });

    const blocks: OcrBlockResult[] = [];
    for (const block of data.blocks ?? []) {
      const cleaned = block.text.trim();
      if (!cleaned) continue;
      blocks.push({
        text: cleaned,
        confidence: typeof block.confidence === 'number' ? block.confidence : null,
        bboxX: block.bbox?.x0 ?? null,
        bboxY: block.bbox?.y0 ?? null,
        bboxWidth: block.bbox ? block.bbox.x1 - block.bbox.x0 : null,
        bboxHeight: block.bbox ? block.bbox.y1 - block.bbox.y0 : null,
      });
    }

    return {
      text: data.text.trim(),
      confidence: typeof data.confidence === 'number' ? data.confidence : 0,
      blocks,
    };
  }

  async dispose(): Promise<void> {
    if (!this.workerPromise) return;
    const worker = await this.workerPromise;
    this.workerPromise = null;
    await worker.terminate();
  }
}
