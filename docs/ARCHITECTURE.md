# Recall — System Architecture

## 1. Overview & Tech Stack

Recall is a local-first desktop document intelligence and retrieval application.

| Layer | Technology |
|-------|------------|
| Desktop | Electron |
| Frontend | React + TypeScript + Vite |
| UI | Tailwind CSS |
| Backend | Node.js + TypeScript + Express (REST) |
| Database | PostgreSQL |
| ORM | Prisma |
| Vector Search | pgvector (768-dim `nomic-embed-text`) |
| Full-Text Search | PostgreSQL Full-Text Search (`tsvector` + `GIN`) |
| Document Processing | Python Microservice (FastAPI) |
| PDF Extraction | PyMuPDF (`fitz`) |
| OCR | PaddleOCR (pluggable `OCREngine` interface) |
| Image Processing | OpenCV (`cv2`) |
| Embeddings | Nomic Embed Text (`nomic-ai/nomic-embed-text-v1.5`) |
| LLM | Gemini API (Cloud) + Ollama (Local) |
| PDF Viewer | PDF.js |

## 2. System Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Electron Desktop Shell                          │
│  ┌───────────────────────────────────┐  ┌────────────────────────────┐ │
│  │  Renderer (React+TS+Vite+Tailwind)│  │   Main Process (Node/TS)   │ │
│  │  - Dashboard & Library            │  │   - Window lifecycle       │ │
│  │  - Global Search (Ctrl+K)         │◄─┼──►- Native file dialogs    │ │
│  │  - PDF.js & Image Viewer          │  │   - Secure IPC (preload)   │ │
│  │  - AI Knowledge Assistant         │  │   - Service lifecycle      │ │
│  └───────────────────────────────────┘  └─────────────┬──────────────┘ │
└────────────────────────────────────────────────────────┼────────────────┘
                                                         │ REST (HTTP/JSON)
                                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│              Node.js + TypeScript + Express Backend (47821)             │
│  - Prisma ORM + PostgreSQL (pgvector + FTS tsvector)                    │
│  - Document Ingestion, SHA-256 Deduplication, Job Queue & Recovery      │
│  - Hybrid Search (PostgreSQL FTS + pgvector Cosine + RRF)               │
│  - RAG Pipeline (Gemini API / Ollama)                                   │
└────────────────────────────────────────────────────────┬────────────────┘
                                                         │ HTTP/JSON
                                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             Python Document Processing Microservice (47822)             │
│  - PyMuPDF: digital text extraction + page-to-PNG rendering             │
│  - OpenCV: grayscale, denoise, CLAHE contrast, deskew, sharpen          │
│  - PaddleOCR: printed + handwritten OCR with bounding boxes & scores    │
│  - Nomic Embed Text: 768-dim embeddings (search_document / search_query)│
└─────────────────────────────────────────────────────────────────────────┘
```
