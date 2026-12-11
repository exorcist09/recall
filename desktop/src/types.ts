export type ProcessingStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'needs_attention';

export type SearchMode = 'keyword' | 'semantic' | 'hybrid';

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text?: string;
  confidence?: number;
}

export interface CollectionItem {
  id: number;
  name: string;
  description: string;
  created_at: string;
  document_count?: number;
}

export interface DocumentItem {
  id: number;
  filename: string;
  originalPath: string;
  fileType: string;
  fileSize: number;
  pageCount: number;
  pagesProcessed: number;
  collectionId: number | null;
  collection?: { id: number; name: string } | null;
  processingStatus: ProcessingStatus;
  errorMessage: string | null;
  importedAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  tags?: Array<{ tag: { id: number; name: string } }>;
}

export interface PageDetail {
  id: number;
  documentId: number;
  pageNumber: number;
  extractedText: string;
  pageImagePath: string | null;
  pageWidth: number;
  pageHeight: number;
  ocrStatus: string;
  ocrConfidence: number | null;
  ocrEngine: string | null;
}

export interface SearchResult {
  chunk_id: number;
  document_id: number;
  filename: string;
  file_type: string;
  page_number: number;
  chunk_text: string;
  snippet: string;
  score: number;
  ocr_confidence: number | null;
  bounding_boxes: BoundingBox[];
}

export interface Citation {
  index: number;
  document_id: number;
  filename: string;
  page_number: number;
  quote: string;
}

export interface RAGResponse {
  answer: string;
  citations: Citation[];
  retrieved_passages: SearchResult[];
  provider: string;
  model: string;
  grounded: boolean;
}

export interface AppStats {
  total_documents: number;
  total_pages: number;
  indexed_pages: number;
  processing_count: number;
  failed_count: number;
  total_chunks: number;
}

export interface AppSettings {
  ocr_engine: string;
  embedding_model: string;
  chunk_size: number;
  chunk_overlap: number;
  llm_provider: 'ollama' | 'gemini';
  ollama_url: string;
  ollama_model: string;
  gemini_model: string;
  gemini_api_key?: string;
  has_gemini_key?: boolean;
  storage_dir?: string;
}
