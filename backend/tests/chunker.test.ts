import { describe, expect, it } from 'vitest';
import { chunkPageText, normalizeText } from '../src/services/chunker.js';

describe('chunkPageText', () => {
  it('normalizes whitespace and returns single chunk for short pages', () => {
    const chunks = chunkPageText('  Hello   world.\r\n\r\n\r\nSecond   line.  ', 800, 150, [
      { x1: 0, y1: 0, x2: 100, y2: 20, text: 'Hello world.' },
    ]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].text).toBe('Hello world.\n\nSecond line.');
    expect(chunks[0].boundingBoxes).toHaveLength(1);
  });

  it('splits long text into overlapping chunks and preserves bounding boxes', () => {
    const sentence = 'Gradient descent minimizes loss by stepping opposite the gradient. ';
    const longText = sentence.repeat(20);
    const chunks = chunkPageText(longText, 250, 50, [
      { x1: 10, y1: 10, x2: 200, y2: 30, text: 'Gradient descent' },
    ]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].chunkIndex).toBe(1);
    expect(chunks[0].boundingBoxes.length).toBe(1);
  });

  it('returns empty array for blank text', () => {
    expect(chunkPageText('   \n\t  ')).toEqual([]);
    expect(normalizeText('a   b')).toBe('a b');
  });
});
