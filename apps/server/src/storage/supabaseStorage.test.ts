import { describe, expect, test } from 'bun:test';
import { SupabaseStorageService } from './supabaseStorage.js';

describe('SupabaseStorageService key builders', () => {
  const storage = new SupabaseStorageService();

  test('builds deterministic private keys for original PDF and page previews', () => {
    expect(storage.originalPdfKey('user_1', 'doc_2')).toBe('user_1/doc_2/original.pdf');
    expect(storage.pagePreviewKey('user_1', 'doc_2', 3)).toBe('user_1/doc_2/pages/page-3.webp');
  });

  test('rejects unsafe path traversal segments', () => {
    expect(() => storage.originalPdfKey('../other', 'doc_2')).toThrow();
    expect(() => storage.originalPdfKey('user_1', 'doc/2')).toThrow();
    expect(() => storage.pagePreviewKey('user_1', 'doc_2', 0)).toThrow();
  });
});
