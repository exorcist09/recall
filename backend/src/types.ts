export type ProcessingStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'needs_attention';

export type OCRStatus = 'not_needed' | 'pending' | 'completed' | 'failed';

export type SearchMode = 'keyword' | 'semantic' | 'hybrid';

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text?: string;
  confidence?: number;
}

export interface DocumentRecord {
  id: number;
  filename: string;
  original_path: string;
  storage_path: string;
  file_hash: string;
  file_type: string;
  file_size: number;
  page_count: number;
  pages_processed: number;
  collection_id: number | null;
  collection_name?: string | null;
  processing_status: ProcessingStatus;
  error_message: string | null;
  imported_at: string;
  updated_at: string;
  last_opened_at: string | null;
  tags?: string[];
}

export interface PageRecord {
  id: number;
  document_id: number;
  page_number: number;
  extracted_text: string;
  page_image_path: string | null;
  page_width: number;
  page_height: number;
  ocr_status: OCRStatus;
  ocr_confidence: number | null;
  ocr_engine: string | null;
}

export interface ChunkRecord {
  id: number;
  document_id: number;
  page_id: number;
  page_number: number;
  chunk_text: string;
  chunk_index: number;
  ocr_confidence: number | null;
  bounding_boxes: BoundingBox[];
  source_file: string;
}

export interface CollectionRecord {
  id: number;
  name: string;
  description: string;
  created_at: string;
  document_count?: number;
}

export interface ProcessingJobRecord {
  id: number;
  document_id: number;
  job_type: 'ingest' | 'reprocess' | 'reindex';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  attempts: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface SearchFilters {
  collection_id?: number;
  file_type?: string;
  document_id?: number;
  status?: ProcessingStatus;
  date_from?: string;
  date_to?: string;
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
  context_before: string | null;
  context_after: string | null;
}

export interface Citation {
  index: number;
  document_id: number;
  filename: string;
  page_number: number;
  quote: string;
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
