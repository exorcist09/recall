import type { BoundingBox } from '../types.js';

export interface PageChunk {
  chunkIndex: number;
  text: string;
  boundingBoxes: BoundingBox[];
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits page text into overlapping chunks while preserving bounding boxes
 * whose text falls inside each chunk.
 */
export function chunkPageText(
  rawText: string,
  chunkSize = 800,
  chunkOverlap = 150,
  pageBlocks: BoundingBox[] = []
): PageChunk[] {
  const text = normalizeText(rawText);
  if (!text) return [];

  const safeSize = Math.max(100, chunkSize);
  const safeOverlap = Math.min(Math.max(0, chunkOverlap), Math.floor(safeSize / 2));

  if (text.length <= safeSize) {
    return [
      {
        chunkIndex: 0,
        text,
        boundingBoxes: pageBlocks,
      },
    ];
  }

  const chunks: PageChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < text.length) {
    let end = Math.min(start + safeSize, text.length);
    if (end < text.length) {
      const slice = text.slice(start, end);
      const lastBreak = Math.max(
        slice.lastIndexOf('\n\n'),
        slice.lastIndexOf('. '),
        slice.lastIndexOf('\n'),
        slice.lastIndexOf(' ')
      );
      if (lastBreak > safeSize * 0.4) {
        end = start + lastBreak + 1;
      }
    }

    const chunkText = text.slice(start, end).trim();
    if (chunkText.length > 0) {
      const lowerChunk = chunkText.toLowerCase();
      const matchedBoxes = pageBlocks.filter((b) => {
        const bt = b.text?.trim().toLowerCase();
        return bt && bt.length > 1 && lowerChunk.includes(bt);
      });
      chunks.push({
        chunkIndex: index++,
        text: chunkText,
        boundingBoxes: matchedBoxes,
      });
    }

    if (end >= text.length) break;
    start = Math.max(start + 1, end - safeOverlap);
  }

  return chunks;
}
