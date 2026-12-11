# Recall — Personal Knowledge Engine

Local-first AI Document Intelligence & Retrieval desktop application.

## Architecture & Tech Stack

- **Desktop:** Electron, React, TypeScript, Vite, Tailwind CSS, PDF.js
- **Backend API:** Node.js, TypeScript, Express (REST)
- **Database & Search:** PostgreSQL, Prisma ORM, `pgvector` (768-dim `nomic-embed-text`), PostgreSQL Full-Text Search (`tsvector` + `GIN`)
- **Document Processing Microservice (`processor/`):** Python, FastAPI, PyMuPDF, OpenCV, PaddleOCR, SentenceTransformers (`nomic-ai/nomic-embed-text-v1.5`)
- **AI Assistant (RAG):** Gemini API (cloud) and Ollama (local)

## Quick Start

1. **Start PostgreSQL with pgvector:**
   ```bash
   docker compose up -d
   ```
   Copy `backend/.env.example` to `backend/.env` and push the Prisma schema:
   ```bash
   npx --prefix backend prisma db push --schema backend/prisma/schema.prisma
   ```

2. **Start the Python Document Processor:**
   ```bash
   processor/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir processor --host 127.0.0.1 --port 47822
   ```

3. **Start the Express Backend:**
   ```bash
   npm --prefix backend run dev
   ```

4. **Start the Electron + React Desktop App:**
   ```bash
   npm --prefix desktop run dev
   ```
