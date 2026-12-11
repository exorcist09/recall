import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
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
const EMBEDDING_MODEL = 'gemini-embedding-2';
const CHAT_MODEL = 'gemini-2.5-flash';

function normalizeEmbeddingDimension(vec: number[]): number[] {
  if (vec.length < EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected at least ${EMBEDDING_DIMENSIONS}-dim embedding, received ${vec.length}`);
  }
  if (vec.length === EMBEDDING_DIMENSIONS) {
    return vec;
  }
  // Truncate MRL embeddings (e.g. 3072 -> 768) and L2-normalize for pgvector cosine similarity
  const sliced = vec.slice(0, EMBEDDING_DIMENSIONS);
  const norm = Math.sqrt(sliced.reduce((sum, v) => sum + v * v, 0));
  return norm > 0 ? sliced.map((v) => v / norm) : sliced;
}

export class GeminiAiProvider implements AiProvider {
  readonly name = 'gemini';
  private embeddingsClient: GoogleGenerativeAIEmbeddings | null = null;
  private chatClient: ChatGoogleGenerativeAI | null = null;

  isConfigured(): boolean {
    return getEnv().GEMINI_API_KEY.trim().length > 0;
  }

  private getEmbeddingsClient(): GoogleGenerativeAIEmbeddings {
    const apiKey = getEnv().GEMINI_API_KEY.trim();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    if (!this.embeddingsClient) {
      this.embeddingsClient = new GoogleGenerativeAIEmbeddings({
        apiKey,
        model: EMBEDDING_MODEL,
      });
    }
    return this.embeddingsClient;
  }

  private getChatClient(): ChatGoogleGenerativeAI {
    const apiKey = getEnv().GEMINI_API_KEY.trim();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    if (!this.chatClient) {
      this.chatClient = new ChatGoogleGenerativeAI({
        apiKey,
        model: CHAT_MODEL,
        temperature: 0.2,
        maxOutputTokens: 1500,
      });
    }
    return this.chatClient;
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const client = this.getEmbeddingsClient();
    const vectors = await client.embedDocuments(texts);
    if (vectors.length !== texts.length) {
      throw new Error(`Expected ${texts.length} embeddings, received ${vectors.length}`);
    }
    return vectors.map(normalizeEmbeddingDimension);
  }

  async embedQuery(text: string): Promise<number[]> {
    const client = this.getEmbeddingsClient();
    const vector = await client.embedQuery(text);
    return normalizeEmbeddingDimension(vector);
  }

  async generateAnswer(params: {
    systemPrompt: string;
    history: AiChatMessage[];
    question: string;
  }): Promise<string> {
    const client = this.getChatClient();
    const messages = [
      new SystemMessage(params.systemPrompt),
      ...params.history.map((m) =>
        m.role === 'user' ? new HumanMessage(m.content) : new AIMessage(m.content),
      ),
      new HumanMessage(params.question),
    ];

    const response = await client.invoke(messages);
    if (typeof response.content === 'string') {
      return response.content.trim();
    }
    return response.content
      .map((part) => (typeof part === 'string' ? part : 'text' in part ? String(part.text) : ''))
      .join('')
      .trim();
  }
}

export const aiProvider: AiProvider = new GeminiAiProvider();
