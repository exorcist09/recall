
<div align="center">

# Recall

**AI-powered document management and knowledge retrieval**

Recall is a document-first intelligence and retrieval workspace for scanned PDFs. It combines private Supabase Storage, Supabase PostgreSQL with pgvector and full-text search, BullMQ/Redis background OCR workers, and AI-powered RAG with page-level citations.

</div>

---

## Overview

Recall is a platform for organizing documents, searching their contents, and interacting with that knowledge using AI.
It uses your documents instead of answering from a model's general knowledge alone, Recall first retrieves the relevant passages from your documents and then asks Gemini to answer using that context.


## Features

| Feature | Description |
| --- | --- |
| **Document management** | Upload, view, and manage documents in one place |
| **AI assistant** | Ask questions and get context-aware answers from your documents |
| **Semantic search** | Find information by meaning, not just exact keywords |
| **Document processing** | Extract content using OCR and PDF processing |
| **Organization** | Group and save documents with folders and bookmarks |
| **Document workspace** | Read and interact with documents in an integrated PDF viewer |
| **Authentication** | User sign-in and protected resources |


## Architecture

### System overview

```mermaid
flowchart LR
    User([User]) --> Web["Web app<br/>Next.js"]
    Web -->|HTTP| API["API server<br/>Express"]
    API --> DB[("PostgreSQL")]
    API --> Storage[("Supabase Storage")]
    API -->|enqueue jobs| Queue[("Redis / BullMQ")]
    Queue --> Worker["Background worker"]
    Worker --> Storage
    Worker --> DB
    Worker -->|embeddings| Gemini["Google Gemini API"]
    API -->|embeddings and answers| Gemini
```

### Document ingestion

```mermaid
sequenceDiagram
    actor U as User
    participant A as API
    participant S as Storage
    participant Q as Queue
    participant W as Worker
    participant G as Gemini
    participant D as PostgreSQL

    U->>A: Upload document
    A->>S: Store file
    A->>Q: Add processing job
    A-->>U: Upload accepted
    Q->>W: Deliver job
    W->>S: Fetch file
    W->>W: Extract text (PDF / OCR)
    W->>W: Split into chunks
    W->>G: Generate embeddings
    W->>D: Save chunks and embeddings
```

### Question answering

```mermaid
sequenceDiagram
    actor U as User
    participant A as API
    participant G as Gemini
    participant D as PostgreSQL

    U->>A: Ask a question
    A->>G: Embed the question
    A->>D: Retrieve relevant chunks
    A->>G: Question plus retrieved context
    G-->>A: Generated answer
    A-->>U: Return answer
```


## Getting Started

### Prerequisites

- [Bun](https://bun.sh/)
- [PostgreSQL](https://www.postgresql.org/) (local or hosted)
- [Redis](https://redis.io/) (local or hosted)
- A [Supabase](https://supabase.com/) project with a Storage bucket
- A [Google AI Studio](https://aistudio.google.com/) API key

### 1. Clone and install

```bash
git clone https://github.com/YOUR_USERNAME/recall.git
cd recall
bun install
```

### 2. Configure environment variables

Create `apps/server/.env`:

```env
PORT=5000
DATABASE_URL=
DIRECT_URL=
REDIS_URL=
API_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=
```

Create `apps/web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

See [Environment Variables](#environment-variables) for what each one does.

### 3. Set up the database

```bash
bunx prisma migrate deploy
bunx prisma generate
```

> If Prisma reports that `DATABASE_URL` is missing, make sure `DATABASE_URL` and `DIRECT_URL` are available to the command run from the repository root, not only in `apps/server/.env`.

### 4. Run the app

Start the backend:

```bash
bun run --filter server dev
```

In a second terminal, start the frontend:

```bash
bun run --filter web dev
```

<!-- TODO: If the BullMQ worker runs as a separate process, add its start command here. -->

| Service | URL |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:5000 |


Recommended order:

1. Provision PostgreSQL, the Storage bucket, and Redis.
2. Set environment variables for each service.
3. Run `bunx prisma migrate deploy` against the production database.
4. Deploy the API and worker.
5. Deploy the frontend with `NEXT_PUBLIC_API_URL` pointing to the API.

> For BullMQ, set the Redis eviction policy to `noeviction` so queued jobs are not silently dropped.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Port 5000 is already in use | On macOS, AirPlay Receiver often uses it. Change `PORT` and `NEXT_PUBLIC_API_URL` together. |
| Documents stay unprocessed | Confirm Redis is reachable and the worker is running. |
| File uploads fail | Check the Supabase URL, service-role key, and bucket name. |
| `--filter` matches nothing | Use the `name` from that app's `package.json`. |

