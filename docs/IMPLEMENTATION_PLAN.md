# Recall — Implementation Plan (TypeScript / Node.js / Express + Electron)

## Phase 1: Environment, Contracts & Compatibility Verification
- [x] Inspect repository and runtimes (Node v26.13.0, npm 11.20.0).
- [x] Verify `node:sqlite` FTS5 support in Node v26.13.0.
- [x] Document Architecture, Implementation Plan, and Frontend/Backend API Contract.
- [ ] Initialize `backend/` TypeScript + Express project and verify `mupdf`, `sharp`, `tesseract.js`, `@huggingface/transformers`, `vitest`.

## Phase 2: Express Backend Core & Storage
- [ ] Set up `backend/src/` structure with Express, Zod validation, structured logging, and config.
- [ ] Implement `node:sqlite` connection manager + versioned SQL migration runner (`001_initial.sql`).
- [ ] Implement document ingestion service: file validation, SHA-256 duplicate detection, updated-file detection, local file storage.
- [ ] Implement persistent SQLite job queue & asynchronous background worker with startup recovery for interrupted `processing` jobs.

## Phase 3: Document Extraction, Image Preprocessing & Pluggable OCR
- [ ] Implement MuPDF (`mupdf`) extractor: page count, dimensions, embedded text extraction, page-to-PNG rendering for scanned/image-only pages.
- [ ] Implement `sharp` preprocessing pipeline: grayscale, median denoise, contrast normalization, sharpening, auto-orientation.
- [ ] Implement pluggable `OCREngine` interface and `TesseractOCREngine` adapter.
- [ ] Test OCR on both printed/scanned PDFs and handwritten note samples.

## Phase 4: Chunking, Embeddings & Hybrid Search
- [ ] Implement page-level overlapping chunker preserving `bounding_boxes`, `page_number`, and `ocr_confidence`.
- [ ] Implement local embedding service (`@huggingface/transformers`) + persisted binary `VectorStore`.
- [ ] Implement SQLite FTS5 keyword search, semantic vector search, and Reciprocal Rank Fusion (RRF) hybrid search with deduplication and filters.

## Phase 5: Electron + React + Vite + Tailwind Desktop App
- [ ] Scaffold Electron + Vite + React + TypeScript + Tailwind CSS application in `desktop/`.
- [ ] Implement secure `electron/main.ts` + `electron/preload.ts` (Express backend lifecycle, native file/folder dialogs, IPC bridge).
- [ ] Build dark-first UI: Sidebar, Dashboard, Document Library, Global Search (`Ctrl+K`) + Search Page, Collections & Tags, Settings.
- [ ] Build PDF.js & Image Viewer with exact page navigation, zoom, thumbnails, text highlight / OCR bounding box overlay, and prev/next match navigation.

## Phase 6: AI Knowledge Assistant (RAG)
- [ ] Implement RAG pipeline: hybrid retrieval → context assembly with `[DocName, p.X]` source tags → LLM generation.
- [ ] Implement `OllamaProvider` (local) and `GeminiProvider` (optional cloud, user-configured key).
- [ ] Build AI Assistant chat UI with clickable page-level citations and expandable retrieved passage inspector.

## Phase 7: End-to-End Verification & GitHub Push
- [ ] Write and run automated `vitest` suite for backend (ingestion, OCR, chunking, FTS5, vector search, RRF, restart recovery, RAG).
- [ ] Build and launch Electron app, verify end-to-end workflows (import PDFs & handwritten images, search, exact page navigation, restart persistence, AI citations).
- [ ] Commit and push to `https://github.com/exorcist09/recall`.
