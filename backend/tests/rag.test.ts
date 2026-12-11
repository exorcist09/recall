import { describe, expect, it, vi } from 'vitest';
import { RAGService } from '../src/services/ragService.js';
import type { SearchService } from '../src/services/searchService.js';
import type { SettingsService } from '../src/services/settingsService.js';

describe('RAGService', () => {
  it('returns ungrounded fallback message when no passages match', async () => {
    const mockSearch = {
      search: vi.fn().mockResolvedValue([]),
    } as unknown as SearchService;

    const mockSettings = {
      getAll: vi.fn().mockResolvedValue({
        llm_provider: 'gemini',
        gemini_api_key: 'test-key',
        gemini_model: 'gemini-2.5-flash',
        ollama_url: 'http://127.0.0.1:11434',
        ollama_model: 'llama3.2',
      }),
    } as unknown as SettingsService;

    const rag = new RAGService(mockSearch, mockSettings);
    const res = await rag.query('What is quantum gravity?');
    expect(res.citations).toEqual([]);
    expect(res.answer).toContain('do not contain sufficient information');
  });
});
