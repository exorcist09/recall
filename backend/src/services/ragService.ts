import type { Citation, SearchResult } from '../types.js';
import type { SearchService } from './searchService.js';
import type { SettingsService } from './settingsService.js';
import { GeminiProvider, OllamaProvider, type ChatMessage, type LLMProvider } from './llm/providers.js';

export interface RAGResponse {
  answer: string;
  citations: Citation[];
  retrieved_passages: SearchResult[];
  provider: string;
  model: string;
  grounded: boolean;
}

export class RAGService {
  constructor(
    private readonly searchService: SearchService,
    private readonly settingsService: SettingsService
  ) {}

  async getProvider(): Promise<LLMProvider> {
    const settings = await this.settingsService.getAll(true);
    if (settings.llm_provider === 'gemini') {
      return new GeminiProvider(settings.gemini_api_key ?? '', settings.gemini_model);
    }
    return new OllamaProvider(settings.ollama_url, settings.ollama_model);
  }

  async status() {
    const provider = await this.getProvider();
    const health = await provider.healthCheck();
    return {
      provider: provider.name,
      model: provider.model,
      available: health.available,
      message: health.message,
    };
  }

  async query(
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
    collectionId?: number,
    topK = 8
  ): Promise<RAGResponse> {
    const provider = await this.getProvider();
    const passages = await this.searchService.search(question, 'hybrid', topK, {
      collection_id: collectionId,
    });

    if (passages.length === 0) {
      return {
        answer:
          'The uploaded documents do not contain sufficient information to answer this question.',
        citations: [],
        retrieved_passages: [],
        provider: provider.name,
        model: provider.model,
        grounded: true,
      };
    }

    const contextBlocks = passages
      .map(
        (p, idx) =>
          `[Source ${idx + 1}] Document: "${p.filename}" | Page: ${p.page_number}\n${p.chunk_text}`
      )
      .join('\n\n---\n\n');

    const systemPrompt = [
      'You are Recall, a personal knowledge engine assistant.',
      'Answer the user ONLY using the provided source passages.',
      'Cite every factual claim inline using [Source N] matching the source numbers below.',
      'Never fabricate document names, page numbers, or facts not present in the sources.',
      'If the provided sources do not contain enough information, state clearly: "The uploaded documents do not contain sufficient information to answer this question."',
      '',
      'SOURCES:',
      contextBlocks,
    ].join('\n');

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
      { role: 'user', content: question },
    ];

    const answer = await provider.generate(messages);

    // Extract only cited source indices; if model omitted brackets, attach top retrieved sources
    const citedIndices = new Set<number>();
    const regex = /\[Source\s+(\d+)\]/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(answer)) !== null) {
      const idx = Number(match[1]);
      if (idx >= 1 && idx <= passages.length) {
        citedIndices.add(idx);
      }
    }

    const indicesToInclude =
      citedIndices.size > 0
        ? Array.from(citedIndices).sort((a, b) => a - b)
        : passages.slice(0, 3).map((_, i) => i + 1);

    const citations: Citation[] = indicesToInclude.map((idx) => {
      const p = passages[idx - 1];
      return {
        index: idx,
        document_id: p.document_id,
        filename: p.filename,
        page_number: p.page_number,
        quote: p.snippet,
      };
    });

    return {
      answer,
      citations,
      retrieved_passages: passages,
      provider: provider.name,
      model: provider.model,
      grounded: true,
    };
  }
}
