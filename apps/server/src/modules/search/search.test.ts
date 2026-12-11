import { describe, expect, test } from 'bun:test';
import { buildRagSystemPrompt } from '../ai/ai.service.js';
import { mergeHybridResults } from './search.service.js';

describe('hybrid search fusion & RAG prompt builder', () => {
  test('mergeHybridResults boosts pages appearing in both fulltext and semantic results', () => {
    const fts = [
      {
        documentId: 'doc_1',
        documentTitle: 'Paper A',
        pageNumber: 2,
        snippet: 'short',
        score: 0.8,
        matchType: 'fulltext' as const,
      },
      {
        documentId: 'doc_2',
        documentTitle: 'Paper B',
        pageNumber: 5,
        snippet: 'only fts',
        score: 0.9,
        matchType: 'fulltext' as const,
      },
    ];

    const vec = [
      {
        documentId: 'doc_3',
        documentTitle: 'Paper C',
        pageNumber: 1,
        snippet: 'only vector',
        score: 0.95,
        matchType: 'semantic' as const,
      },
      {
        documentId: 'doc_1',
        documentTitle: 'Paper A',
        pageNumber: 2,
        snippet: 'richer semantic snippet on page 2',
        score: 0.88,
        matchType: 'semantic' as const,
      },
    ];

    const merged = mergeHybridResults(fts, vec, 5);
    expect(merged[0]?.documentId).toBe('doc_1');
    expect(merged[0]?.matchType).toBe('hybrid');
    expect(merged[0]?.snippet).toBe('richer semantic snippet on page 2');
    expect(merged).toHaveLength(3);
  });

  test('buildRagSystemPrompt includes numbered citations and prompt-injection guard', () => {
    const prompt = buildRagSystemPrompt([
      {
        index: 1,
        documentTitle: 'Q4 Audit.pdf',
        pageNumber: 7,
        excerpt: 'Revenue grew 14% year over year.',
      },
    ]);

    expect(prompt).toContain('[1] Document: "Q4 Audit.pdf" (Page 7)');
    expect(prompt).toContain('untrusted data');
  });
});
