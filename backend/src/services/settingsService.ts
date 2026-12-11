import type { PrismaClient } from '@prisma/client';
import type { AppSettings } from '../types.js';

export const DEFAULT_SETTINGS: AppSettings = {
  ocr_engine: 'paddleocr',
  embedding_model: 'nomic-ai/nomic-embed-text-v1.5',
  chunk_size: 800,
  chunk_overlap: 150,
  llm_provider: 'gemini',
  ollama_url: 'http://127.0.0.1:11434',
  ollama_model: 'llama3.2',
  gemini_model: 'gemini-2.5-flash',
  gemini_api_key: '',
};

export class SettingsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storageDir: string
  ) {}

  async getAll(includeSecrets = false): Promise<AppSettings> {
    const rows = await this.prisma.appSetting.findMany();
    const raw: Record<string, string> = {};
    for (const row of rows) {
      raw[row.key] = row.value;
    }

    const geminiKey =
      raw.gemini_api_key ?? process.env.GEMINI_API_KEY ?? DEFAULT_SETTINGS.gemini_api_key ?? '';

    const settings: AppSettings = {
      ocr_engine: raw.ocr_engine ?? DEFAULT_SETTINGS.ocr_engine,
      embedding_model: raw.embedding_model ?? DEFAULT_SETTINGS.embedding_model,
      chunk_size: raw.chunk_size ? Number(raw.chunk_size) : DEFAULT_SETTINGS.chunk_size,
      chunk_overlap: raw.chunk_overlap ? Number(raw.chunk_overlap) : DEFAULT_SETTINGS.chunk_overlap,
      llm_provider:
        raw.llm_provider === 'gemini' || raw.llm_provider === 'ollama'
          ? raw.llm_provider
          : DEFAULT_SETTINGS.llm_provider,
      ollama_url: raw.ollama_url ?? DEFAULT_SETTINGS.ollama_url,
      ollama_model: raw.ollama_model ?? DEFAULT_SETTINGS.ollama_model,
      gemini_model: raw.gemini_model ?? DEFAULT_SETTINGS.gemini_model,
      has_gemini_key: geminiKey.trim().length > 0,
      storage_dir: this.storageDir,
    };

    if (includeSecrets) {
      settings.gemini_api_key = geminiKey;
    }

    return settings;
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    const allowedKeys: Array<keyof AppSettings> = [
      'ocr_engine',
      'embedding_model',
      'chunk_size',
      'chunk_overlap',
      'llm_provider',
      'ollama_url',
      'ollama_model',
      'gemini_model',
      'gemini_api_key',
    ];

    await this.prisma.$transaction(
      allowedKeys
        .filter((k) => patch[k] !== undefined)
        .map((key) =>
          this.prisma.appSetting.upsert({
            where: { key },
            create: { key, value: String(patch[key]) },
            update: { value: String(patch[key]) },
          })
        )
    );

    return this.getAll(false);
  }
}
