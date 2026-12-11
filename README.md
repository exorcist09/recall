# Recall

Recall is a TypeScript-first document intelligence and retrieval workspace for scanned PDFs. It combines private Supabase Storage, Supabase PostgreSQL with `pgvector` and full-text search, BullMQ/Redis background OCR workers, and Gemini-powered RAG with page-level citations.

## Stack

- **Frontend:** Next.js, TypeScript, Tailwind CSS, shadcn/ui, Zustand, TanStack Query, React Hook Form, Zod, PDF.js
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, JWT, Multer
- **Database & Storage:** Supabase PostgreSQL, `pgvector`, Supabase Storage (private bucket)
- **Queue & OCR:** Redis (Docker Compose), BullMQ, Tesseract.js, Sharp
- **AI / RAG:** Gemini API, LangChain.js

## Prerequisites

- [Bun](https://bun.sh/) (`>= 1.2`)
- [Node.js](https://nodejs.org/) (`>= 20`)
- [Docker](https://www.docker.com/) & Docker Compose
- A Supabase project with PostgreSQL (`pgvector` enabled) and a private Storage bucket named `recall-documents`
- A Gemini API key

## Setup

1. Install dependencies:

   ```bash
   bun install
   ```

2. Configure environment variables:

   - Copy `apps/server/.env.example` to `apps/server/.env` and fill in your Supabase, Redis, Gemini, and JWT secrets.
   - Copy `apps/web/.env.local.example` to `apps/web/.env.local`.

3. Enable `pgvector` in Supabase SQL Editor if not already enabled:

   ```sql
   create extension if not exists vector;
   ```

4. Generate the Prisma client and apply migrations:

   ```bash
   bun run db:generate
   bun run db:migrate
   ```

5. Start Redis:

   ```bash
   docker compose up -d
   ```

## Development

Start the Next.js frontend, Express API, and BullMQ OCR worker concurrently:

```bash
bun run dev
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`
- Redis: `localhost:6379`

## Verification

```bash
bun run typecheck
bun run test
bun run build
```
