# Recall — Frontend / Backend Communication Contract

Base URL (local): `http://127.0.0.1:<port>/api/v1`

## 1. Health & System
- `GET /health` → `{ status: "ok", version, db_ready, faiss_vectors, ocr_engine, embedding_model }`
- `GET /stats` → `{ total_documents, total_pages, indexed_pages, processing_count, failed_count, total_chunks }`

## 2. Documents
- `POST /documents/import` (multipart/form-data or JSON local paths)
  - Body: `{ paths: string[], collection_id?: number }` (Electron passes native dialog paths directly to avoid unnecessary uploads)
  - Response: `{ imported: Document[], skipped_duplicates: string[], updated: Document[], errors: { path, error }[] }`
- `GET /documents`
  - Query: `collection_id?, status?, file_type?, search?, sort_by?, sort_dir?`
  - Response: `{ documents: Document[] }`
- `GET /documents/{id}` → `DocumentDetail` (includes `pages` summary and `tags`)
- `GET /documents/{id}/file` → Streams original PDF/image bytes (for PDF.js / image viewer)
- `GET /documents/{id}/pages/{page_number}` → `{ page_number, extracted_text, page_width, page_height, ocr_status, ocr_confidence, ocr_engine, image_url }`
- `GET /documents/{id}/pages/{page_number}/image` → Streams rendered/original page PNG
- `POST /documents/{id}/reprocess` → Re-queues document for extraction/OCR/indexing
- `PATCH /documents/{id}` → `{ collection_id?, tags? }`
- `DELETE /documents/{id}` → Deletes document, pages, chunks, FAISS vectors, and local files

## 3. Search
- `POST /search`
  - Body: `{ query: string, mode: "keyword" | "semantic" | "hybrid", limit?: number, filters?: { collection_id?, file_type?, document_id?, status?, date_from?, date_to? } }`
  - Response: `{ query, mode, total, results: SearchResult[] }`
  - `SearchResult`: `{ chunk_id, document_id, filename, file_type, page_number, chunk_text, snippet, score, ocr_confidence, bounding_boxes, context_before, context_after }`

## 4. Collections & Tags
- `GET /collections` → `{ collections: Collection[] }`
- `POST /collections` → `{ name, description? }`
- `PATCH /collections/{id}` → `{ name?, description? }`
- `DELETE /collections/{id}`
- `GET /tags` → `{ tags: Tag[] }`

## 5. AI Knowledge Assistant (RAG)
- `POST /assistant/query`
  - Body: `{ question: string, history?: { role: "user" | "assistant", content: string }[], collection_id?: number, top_k?: number }`
  - Response: `{ answer: string, citations: Citation[], retrieved_passages: SearchResult[], provider: string, model: string, grounded: boolean }`
  - `Citation`: `{ index: number, document_id: number, filename: string, page_number: number, quote: string }`
- `GET /assistant/status` → `{ provider, model, available, message }`

## 6. Settings & Maintenance
- `GET /settings` → `{ ocr_engine, embedding_model, chunk_size, chunk_overlap, llm_provider, ollama_url, ollama_model, gemini_model, has_gemini_key, storage_dir }`
- `PATCH /settings` → Updates configuration
- `POST /settings/reindex` → Rebuilds FTS5 and FAISS indexes from stored pages
