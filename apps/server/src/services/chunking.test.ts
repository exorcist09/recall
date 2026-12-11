import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { preprocessImageForOcr } from '../modules/ocr/pdfProcessor.js';
import { estimateTokenCount, splitPageTextIntoChunks } from './chunking.service.js';

describe('chunking and OCR image preprocessing', () => {
  test('splitPageTextIntoChunks splits long text into overlapping token-bounded chunks', async () => {
    const longParagraph = Array.from({ length: 120 }, (_, i) => `keyword${i} calibration data`).join(' ');
    const chunks = await splitPageTextIntoChunks(3, longParagraph);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.pageNumber).toBe(3);
    expect(chunks[0]?.chunkIndex).toBe(0);
    expect(estimateTokenCount(chunks[0]!.content)).toBeGreaterThan(10);
  });

  test('preprocessImageForOcr outputs valid grayscale PNG buffer', async () => {
    const rawPng = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .png()
      .toBuffer();

    const processed = await preprocessImageForOcr(rawPng);
    const meta = await sharp(processed).metadata();
    expect(meta.format).toBe('png');
    expect(meta.channels).toBe(1);
  });
});
