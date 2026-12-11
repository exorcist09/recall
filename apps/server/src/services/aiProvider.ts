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
        model: 'text-embedding-004',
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
        model: 'gemini-2.5-flash',
        temperature: 0.2,
        maxOutputTokens: 1500,
      });
    }
    return this.chatClient;
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const client = this.getEmbeddingsClient();
    return client.embedDocuments(texts);
  }

  async embedQuery(text: string): Promise<number[]> {
    const client = this.getEmbeddingsClient();
    return client.embedQuery(text);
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
      return response.content;
    }
    return response.content
      .map((part) => (typeof part === 'string' ? part : 'text' in part ? String(part.text) : ''))
      .join('')
      .trim();
  }
}

export const aiProvider: AiProvider = new GeminiAiProvider();
