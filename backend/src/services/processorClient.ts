import type { BoundingBox } from '../types.js';

export interface ProcessedPageResponse {
  page_number?: number;
  width: number;
  height: number;
  text: string;
  ocr_status: 'not_needed' | 'completed' | 'failed';
  ocr_confidence: number;
  ocr_engine: string;
  blocks: BoundingBox[];
}

export class ProcessorClient {
  constructor(private readonly baseUrl: string) {}

  async health(): Promise<{ status: string; ocr_engine: string; embedding_model: string }> {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) {
      throw new Error(`Processor health check failed: ${res.status}`);
    }
    return res.json() as Promise<{ status: string; ocr_engine: string; embedding_model: string }>;
  }

  async getPdfInfo(pdfPath: string): Promise<{ page_count: number }> {
    const res = await fetch(`${this.baseUrl}/process/pdf-info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pdf_path: pdfPath }),
    });
    if (!res.ok) {
      throw new Error(`PDF info failed (${res.status}): ${await res.text()}`);
    }
    return res.json() as Promise<{ page_count: number }>;
  }

  async processPdfPage(
    pdfPath: string,
    pageNumber: number,
    renderOutputPath: string,
    dpi = 200
  ): Promise<ProcessedPageResponse> {
    const res = await fetch(`${this.baseUrl}/process/pdf-page`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pdf_path: pdfPath,
        page_number: pageNumber,
        render_output_path: renderOutputPath,
        dpi,
      }),
    });
    if (!res.ok) {
      throw new Error(`Process PDF page failed (${res.status}): ${await res.text()}`);
    }
    return res.json() as Promise<ProcessedPageResponse>;
  }

  async processImage(
    imagePath: string,
    preprocessedOutputPath?: string
  ): Promise<ProcessedPageResponse> {
    const res = await fetch(`${this.baseUrl}/process/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_path: imagePath,
        preprocessed_output_path: preprocessedOutputPath,
      }),
    });
    if (!res.ok) {
      throw new Error(`Process image failed (${res.status}): ${await res.text()}`);
    }
    return res.json() as Promise<ProcessedPageResponse>;
  }

  async embed(texts: string[], isQuery = false): Promise<number[][]> {
    if (texts.length === 0) return [];
    const res = await fetch(`${this.baseUrl}/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts, is_query: isQuery }),
    });
    if (!res.ok) {
      throw new Error(`Embed failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { vectors: number[][] };
    return data.vectors;
  }
}
