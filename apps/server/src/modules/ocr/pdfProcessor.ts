import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';
import type { OcrBlockResult, OcrProvider } from './ocr.provider.js';

export interface ProcessedPdfPage {
  pageNumber: number;
  width: number;
  height: number;
  text: string;
  confidence: number;
  previewWebp: Buffer;
  blocks: OcrBlockResult[];
}

class NodeCanvasFactory {
  create(width: number, height: number) {
    const canvas = createCanvas(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
    const context = canvas.getContext('2d');
    return { canvas, context };
  }

  reset(canvasAndContext: { canvas: ReturnType<typeof createCanvas>; context: SKRSContext2D }, width: number, height: number) {
    canvasAndContext.canvas.width = Math.max(1, Math.floor(width));
    canvasAndContext.canvas.height = Math.max(1, Math.floor(height));
  }

  destroy(canvasAndContext: { canvas: ReturnType<typeof createCanvas> | null; context: SKRSContext2D | null }) {
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }
}

/** Preprocesses a rendered page PNG for OCR accuracy (grayscale, contrast, sharpen). */
export async function preprocessImageForOcr(pngBuffer: Buffer): Promise<Buffer> {
  return sharp(pngBuffer)
    .grayscale()
    .toColourspace('b-w')
    .normalize()
    .sharpen()
    .png()
    .toBuffer();
}

export async function processPdfBuffer(
  pdfBuffer: Buffer,
  ocrProvider: OcrProvider,
): Promise<{ pageCount: number; pages: ProcessedPdfPage[] }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableFontFace: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pages: ProcessedPdfPage[] = [];
  const canvasFactory = new NodeCanvasFactory();

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdfDoc.getPage(pageNumber);

      // Extract native PDF text first; fall back to OCR when scanned/image-only
      const textContent = await page.getTextContent();
      const embeddedText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const viewport = page.getViewport({ scale: 2.0 });
      const { canvas, context } = canvasFactory.create(viewport.width, viewport.height);

      await page.render({
        canvasContext: context as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;

      const rawPng = canvas.toBuffer('image/png');
      const previewWebp = await sharp(rawPng)
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();

      let finalText = embeddedText;
      let confidence = 100;
      let blocks: OcrBlockResult[] = [];

      if (embeddedText.length < 40) {
        const ocrInput =
          ocrProvider.name === 'gemini-vision' ? rawPng : await preprocessImageForOcr(rawPng);
        const ocr = await ocrProvider.recognize(ocrInput);
        finalText = ocr.text;
        confidence = ocr.confidence;
        blocks = ocr.blocks;
      } else {
        blocks = [
          {
            text: embeddedText,
            confidence: 100,
            bboxX: null,
            bboxY: null,
            bboxWidth: null,
            bboxHeight: null,
          },
        ];
      }

      pages.push({
        pageNumber,
        width: Math.round(viewport.width),
        height: Math.round(viewport.height),
        text: finalText,
        confidence,
        previewWebp,
        blocks,
      });

      page.cleanup();
    }
  } finally {
    await pdfDoc.destroy();
  }

  return { pageCount, pages };
}
