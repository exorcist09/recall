import { GoogleGenAI } from '@google/genai';
import { getEnv } from '../config/env.js';

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiProvider {
  readonly name: string;
  isConfigured(): boolean;
  embedTexts(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
  generateAnswer(params: {
    systemPrompt: string;
    history: AiChatMessage[];
    question: string;
  }): Promise<string>;
}

export const EMBEDDING_DIMENSIONS = 768;
const EMBEDDING_MODEL = 'gemini-embedding-001';
const CHAT_MODEL = 'gemini-2.5-flash';
const EMBEDDING_BATCH_SIZE = 100;

export class GeminiAiProvider implements AiProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI | null = null;

  isConfigured(): boolean {
    return getEnv().GEMINI_API_KEY.trim().length > 0;
  }

  private getClient(): GoogleGenAI {
    const apiKey = getEnv().GEMINI_API_KEY.trim();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  private async embedBatch(texts: string[]): Promise<number[][]> {
    const client = this.getClient();
    const response = await client.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const vectors = (response.embeddings ?? []).map((item) => item.values ?? []);
    if (vectors.length !== texts.length) {
      throw new Error(`Expected ${texts.length} embeddings, received ${vectors.length}`);
    }
    for (const vec of vectors) {
      if (vec.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dim embedding, received ${vec.length}`);
      }
    }
    return vectors;
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const results: number[][] = [];
    for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
      const slice = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
      const batchVectors = await this.embedBatch(slice);
      results.push(...batchVectors);
    }
    return results;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embedBatch([text]);
    if (!vector) {
      throw new Error('Failed to generate query embedding');
    }
    return vector;
  }

  async generateAnswer(params: {
    systemPrompt: string;
    history: AiChatMessage[];
    question: string;
  }): Promise<string> {
    const client = this.getClient();
    const contents = [
      ...params.history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      {
        role: 'user',
        parts: [{ text: params.question }],
      },
    ];

    const response = await client.models.generateContent({
      model: CHAT_MODEL,
      contents,
      config: {
        systemInstruction: params.systemPrompt,
        temperature: 0.2,
        maxOutputTokens: 1500,
      },
    });

    return (response.text ?? '').trim();
  }
}

export const aiProvider: AiProvider = new GeminiAiProvider();
