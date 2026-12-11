import { GoogleGenAI } from '@google/genai';
import { createWorker, type Worker } from 'tesseract.js';
import { getEnv } from '../../config/env.js';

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

export class GeminiVisionOcrProvider implements OcrProvider {
  readonly name = 'gemini-vision';
  private client: GoogleGenAI | null = null;
  private readonly fallback = new TesseractOcrProvider();

  private getClient(): GoogleGenAI | null {
    const apiKey = getEnv().GEMINI_API_KEY.trim();
    if (!apiKey) return null;
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  async recognize(imageBuffer: Buffer): Promise<OcrPageResult> {
    const client = this.getClient();
    if (!client) {
      return this.fallback.recognize(imageBuffer);
    }

    try {
      const response = await client.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'image/png',
                  data: imageBuffer.toString('base64'),
                },
              },
              {
                text: 'Transcribe all printed and handwritten text from this page accurately in reading order. Preserve headings, lists, and line breaks. Output ONLY the transcribed text with no commentary or markdown code fences.',
              },
            ],
          },
        ],
        config: {
          temperature: 0,
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        return { text: '', confidence: 0, blocks: [] };
      }

      const blocks: OcrBlockResult[] = text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => ({
          text: p,
          confidence: 95,
          bboxX: null,
          bboxY: null,
          bboxWidth: null,
          bboxHeight: null,
        }));

      return { text, confidence: 95, blocks };
    } catch (err) {
      console.warn(
        '[ocr] Gemini Vision OCR failed, falling back to Tesseract:',
        err instanceof Error ? err.message : err,
      );
      return this.fallback.recognize(imageBuffer);
    }
  }

  async dispose(): Promise<void> {
    await this.fallback.dispose();
  }
}

export function createOcrProvider(): OcrProvider {
  return getEnv().GEMINI_API_KEY.trim().length > 0
    ? new GeminiVisionOcrProvider()
    : new TesseractOcrProvider();
}
