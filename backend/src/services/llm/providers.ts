export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMProvider {
  readonly name: string;
  readonly model: string;
  healthCheck(): Promise<{ available: boolean; message: string }>;
  generate(messages: ChatMessage[]): Promise<string>;
}

export class OllamaProvider implements LLMProvider {
  readonly name = 'ollama';

  constructor(
    private readonly baseUrl: string,
    public readonly model: string
  ) {}

  async healthCheck(): Promise<{ available: boolean; message: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      if (!res.ok) {
        return { available: false, message: `Ollama returned ${res.status}` };
      }
      return { available: true, message: `Ollama ready (${this.model})` };
    } catch {
      return {
        available: false,
        message: 'Ollama is not running. Start Ollama locally or switch to Gemini API in Settings.',
      };
    }
  }

  async generate(messages: ChatMessage[]): Promise<string> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: false,
      }),
    });
    if (!res.ok) {
      throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content ?? '';
  }
}

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini';

  constructor(
    private readonly apiKey: string,
    public readonly model: string
  ) {}

  async healthCheck(): Promise<{ available: boolean; message: string }> {
    if (!this.apiKey.trim()) {
      return {
        available: false,
        message: 'Gemini API key is not configured. Add your key in Settings.',
      };
    }
    return { available: true, message: `Gemini ready (${this.model})` };
  }

  async generate(messages: ChatMessage[]): Promise<string> {
    if (!this.apiKey.trim()) {
      throw new Error('Gemini API key is not configured.');
    }

    const systemParts = messages
      .filter((m) => m.role === 'system')
      .map((m) => ({ text: m.content }));

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const body: Record<string, unknown> = {
      contents,
      generationConfig: { temperature: 0.2 },
    };
    if (systemParts.length > 0) {
      body.systemInstruction = { parts: systemParts };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  }
}
