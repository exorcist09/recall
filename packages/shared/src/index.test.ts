import { describe, expect, test } from 'bun:test';
import { buildSnippet, formatBytes, isPdfBuffer, sanitizeFilename } from './index';

describe('shared utilities', () => {
  test('isPdfBuffer verifies %PDF- magic bytes', () => {
    expect(isPdfBuffer(new TextEncoder().encode('%PDF-1.7\n'))).toBe(true);
    expect(isPdfBuffer(new TextEncoder().encode('PK\x03\x04'))).toBe(false);
    expect(isPdfBuffer(new Uint8Array([0x25, 0x50]))).toBe(false);
  });

  test('sanitizeFilename strips traversal and unsafe chars', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('my report (2026).pdf')).toBe('my_report__2026_.pdf');
    expect(sanitizeFilename('...')).toBe('document.pdf');
  });

  test('formatBytes formats sizes human-readably', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  test('buildSnippet centers around matched term', () => {
    const text = 'A'.repeat(150) + ' neural network calibration details ' + 'B'.repeat(150);
    const snippet = buildSnippet(text, 'calibration', 80);
    expect(snippet).toContain('calibration');
    expect(snippet.length).toBeLessThanOrEqual(86);
  });
});
