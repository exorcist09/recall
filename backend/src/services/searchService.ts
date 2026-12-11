import { Prisma, type PrismaClient } from '@prisma/client';
import type { BoundingBox, SearchFilters, SearchMode, SearchResult } from '../types.js';
import type { ProcessorClient } from './processorClient.js';

interface RawSearchRow {
  chunk_id: number;
  document_id: number;
  filename: string;
  file_type: string;
  page_number: number;
  chunk_text: string;
  ocr_confidence: number | null;
  bounding_boxes: unknown;
  score: number;
}

export class SearchService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly processor: ProcessorClient
  ) {}

  async search(
    query: string,
    mode: SearchMode = 'hybrid',
    limit = 20,
    filters: SearchFilters = {}
  ): Promise<SearchResult[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    if (mode === 'keyword') {
      return this.keywordSearch(trimmed, limit, filters);
    }
    if (mode === 'semantic') {
      return this.semanticSearch(trimmed, limit, filters);
    }

    // Hybrid: Reciprocal Rank Fusion (RRF) combining FTS + pgvector
    const [kwResults, semResults] = await Promise.all([
      this.keywordSearch(trimmed, Math.max(limit * 2, 30), filters),
      this.semanticSearch(trimmed, Math.max(limit * 2, 30), filters).catch(() => []),
    ]);

    return this.reciprocalRankFusion(kwResults, semResults, limit);
  }

  private buildFilterClauses(filters: SearchFilters): Prisma.Sql[] {
    const clauses: Prisma.Sql[] = [];
    if (filters.collection_id !== undefined) {
      clauses.push(Prisma.sql`d.collection_id = ${filters.collection_id}`);
    }
    if (filters.file_type) {
      clauses.push(Prisma.sql`d.file_type = ${filters.file_type}`);
    }
    if (filters.document_id !== undefined) {
      clauses.push(Prisma.sql`d.id = ${filters.document_id}`);
    }
    if (filters.status) {
      clauses.push(Prisma.sql`d.processing_status = ${filters.status}`);
    }
    if (filters.date_from) {
      clauses.push(Prisma.sql`d.imported_at >= ${new Date(filters.date_from)}`);
    }
    if (filters.date_to) {
      clauses.push(Prisma.sql`d.imported_at <= ${new Date(filters.date_to)}`);
    }
    return clauses;
  }

  async keywordSearch(
    query: string,
    limit = 20,
    filters: SearchFilters = {}
  ): Promise<SearchResult[]> {
    const filterClauses = this.buildFilterClauses(filters);
    const whereFilters =
      filterClauses.length > 0
        ? Prisma.sql`AND ${Prisma.join(filterClauses, ' AND ')}`
        : Prisma.empty;

    // 1) PostgreSQL Full-Text Search via tsvector + GIN
    const ftsRows = await this.prisma.$queryRaw<RawSearchRow[]>(Prisma.sql`
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.filename,
        d.file_type,
        c.page_number,
        c.chunk_text,
        c.ocr_confidence,
        c.bounding_boxes,
        ts_rank(c.search_vector, websearch_to_tsquery('english', ${query}))::float8 AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.search_vector @@ websearch_to_tsquery('english', ${query})
      ${whereFilters}
      ORDER BY score DESC
      LIMIT ${limit}
    `);

    if (ftsRows.length >= limit) {
      return ftsRows.map((r) => this.toSearchResult(r, query));
    }

    // 2) Exact/partial ILIKE fallback for substrings or phrases not matched by stemmer
    const seen = new Set(ftsRows.map((r) => r.chunk_id));
    const ilikePattern = `%${query}%`;
    const fallbackRows = await this.prisma.$queryRaw<RawSearchRow[]>(Prisma.sql`
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.filename,
        d.file_type,
        c.page_number,
        c.chunk_text,
        c.ocr_confidence,
        c.bounding_boxes,
        0.25::float8 AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.chunk_text ILIKE ${ilikePattern}
      ${whereFilters}
      LIMIT ${limit}
    `);

    const merged = [...ftsRows];
    for (const row of fallbackRows) {
      if (!seen.has(row.chunk_id)) {
        seen.add(row.chunk_id);
        merged.push(row);
      }
      if (merged.length >= limit) break;
    }

    return merged.map((r) => this.toSearchResult(r, query));
  }

  async semanticSearch(
    query: string,
    limit = 20,
    filters: SearchFilters = {}
  ): Promise<SearchResult[]> {
    const vectors = await this.processor.embed([query], true);
    if (vectors.length === 0) return [];
    const vectorLiteral = `[${vectors[0].join(',')}]`;

    const filterClauses = this.buildFilterClauses(filters);
    const whereFilters =
      filterClauses.length > 0
        ? Prisma.sql`AND ${Prisma.join(filterClauses, ' AND ')}`
        : Prisma.empty;

    const rows = await this.prisma.$queryRaw<RawSearchRow[]>(Prisma.sql`
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.filename,
        d.file_type,
        c.page_number,
        c.chunk_text,
        c.ocr_confidence,
        c.bounding_boxes,
        (1 - (c.embedding <=> ${vectorLiteral}::vector))::float8 AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.embedding IS NOT NULL
      ${whereFilters}
      ORDER BY c.embedding <=> ${vectorLiteral}::vector ASC
      LIMIT ${limit}
    `);

    return rows.map((r) => this.toSearchResult(r, query));
  }

  private reciprocalRankFusion(
    kwResults: SearchResult[],
    semResults: SearchResult[],
    limit: number,
    k = 60
  ): SearchResult[] {
    const scores = new Map<number, { score: number; result: SearchResult }>();

    kwResults.forEach((res, idx) => {
      const rrf = 1 / (k + idx + 1);
      scores.set(res.chunk_id, { score: rrf, result: res });
    });

    semResults.forEach((res, idx) => {
      const rrf = 1 / (k + idx + 1);
      const existing = scores.get(res.chunk_id);
      if (existing) {
        existing.score += rrf;
      } else {
        scores.set(res.chunk_id, { score: rrf, result: res });
      }
    });

    return Array.from(scores.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => ({
        ...entry.result,
        score: Number(entry.score.toFixed(6)),
      }));
  }

  private toSearchResult(row: RawSearchRow, query: string): SearchResult {
    const text = row.chunk_text;
    const lowerText = text.toLowerCase();
    const lowerQuery = query.toLowerCase();
    const idx = lowerText.indexOf(lowerQuery);

    let snippet = text.slice(0, 220);
    if (idx >= 0) {
      const start = Math.max(0, idx - 80);
      const end = Math.min(text.length, idx + query.length + 140);
      snippet = `${start > 0 ? '...' : ''}${text.slice(start, end)}${end < text.length ? '...' : ''}`;
    } else if (text.length > 220) {
      snippet = `${text.slice(0, 220)}...`;
    }

    const boxes = Array.isArray(row.bounding_boxes)
      ? (row.bounding_boxes as BoundingBox[])
      : [];

    return {
      chunk_id: Number(row.chunk_id),
      document_id: Number(row.document_id),
      filename: row.filename,
      file_type: row.file_type,
      page_number: Number(row.page_number),
      chunk_text: text,
      snippet,
      score: Number(row.score),
      ocr_confidence: row.ocr_confidence !== null ? Number(row.ocr_confidence) : null,
      bounding_boxes: boxes,
      context_before: null,
      context_after: null,
    };
  }
}
