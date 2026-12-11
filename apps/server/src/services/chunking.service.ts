import { TokenTextSplitter } from '@langchain/textsplitters';

export interface TextChunkPayload {
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
}

const splitter = new TokenTextSplitter({
  chunkSize: 450,
  chunkOverlap: 60,
});

export function estimateTokenCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words * 1.3));
}

export async function splitPageTextIntoChunks(
  pageNumber: number,
  text: string,
): Promise<TextChunkPayload[]> {
  const cleaned = text.trim();
  if (!cleaned) return [];

  const parts = await splitter.splitText(cleaned);
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((content, chunkIndex) => ({
      pageNumber,
      chunkIndex,
      content,
      tokenCount: estimateTokenCount(content),
    }));
}
