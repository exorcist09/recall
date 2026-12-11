import { Prisma } from '@prisma/client';
import { buildSnippet } from '@recall/shared';
import type { SearchMode, SearchResultDto } from '@recall/types';
import { prisma } from '../../database/prisma.js';
import { EMBEDDING_DIMENSIONS, aiProvider } from '../../services/aiProvider.js';

interface RawFtsRow {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  ocrText: string;
  rank: number;
}

interface RawVectorRow {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  content: string;
  similarity: number;
}

function toVectorSql(vec: number[]): string {
  if (vec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dim query embedding, got ${vec.length}`);
  }
  return `[${vec.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}

export function mergeHybridResults(
  ftsResults: SearchResultDto[],
  vectorResults: SearchResultDto[],
  limit: number,
): SearchResultDto[] {
  const k = 60;
  const map = new Map<
    string,
    { item: SearchResultDto; rrf: number; seenFts: boolean; seenVec: boolean }
  >();

  ftsResults.forEach((item, idx) => {
    const key = `${item.documentId}:${item.pageNumber}`;
    const rrf = 1 / (k + idx + 1);
    map.set(key, { item, rrf, seenFts: true, seenVec: false });
  });

  vectorResults.forEach((item, idx) => {
    const key = `${item.documentId}:${item.pageNumber}`;
    const rrf = 1 / (k + idx + 1);
    const existing = map.get(key);
    if (existing) {
      existing.rrf += rrf;
      existing.seenVec = true;
      if (item.snippet.length > existing.item.snippet.length) {
        existing.item = { ...existing.item, snippet: item.snippet };
      }
    } else {
      map.set(key, { item, rrf, seenFts: false, seenVec: true });
    }
  });

  return [...map.values()]
    .sort((a, b) => b.rrf - a.rrf)
    .slice(0, limit)
    .map((entry) => ({
      ...entry.item,
      score: Number(entry.rrf.toFixed(5)),
      matchType: entry.seenFts && entry.seenVec ? 'hybrid' : entry.item.matchType,
    }));
}

export async function runFullTextSearch(params: {
  userId: string;
  query: string;
  documentId?: string;
  folderId?: string;
  limit: number;
}): Promise<SearchResultDto[]> {
  const docFilter = params.documentId
    ? Prisma.sql`AND d."id" = ${params.documentId}`
    : Prisma.empty;
  const folderFilter = params.folderId
    ? Prisma.sql`AND d."folderId" = ${params.folderId}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<RawFtsRow[]>(Prisma.sql`
    SELECT
      p."documentId" AS "documentId",
      d."title" AS "documentTitle",
      p."pageNumber" AS "pageNumber",
      COALESCE(p."ocrText", '') AS "ocrText",
      ts_rank(to_tsvector('english', COALESCE(p."ocrText", '')), plainto_tsquery('english', ${params.query})) AS "rank"
    FROM "DocumentPage" p
    INNER JOIN "Document" d ON d."id" = p."documentId"
    WHERE p."userId" = ${params.userId}
      AND d."userId" = ${params.userId}
      AND d."status" = 'COMPLETED'
      AND to_tsvector('english', COALESCE(p."ocrText", '')) @@ plainto_tsquery('english', ${params.query})
      ${docFilter}
      ${folderFilter}
    ORDER BY "rank" DESC, p."pageNumber" ASC
    LIMIT ${params.limit}
  `);

  return rows.map((row) => ({
    documentId: row.documentId,
    documentTitle: row.documentTitle,
    pageNumber: row.pageNumber,
    snippet: buildSnippet(row.ocrText, params.query),
    score: Number(row.rank),
    matchType: 'fulltext',
  }));
}

export async function runSemanticSearch(params: {
  userId: string;
  query: string;
  documentId?: string;
  folderId?: string;
  limit: number;
}): Promise<SearchResultDto[]> {
  if (!aiProvider.isConfigured()) {
    return [];
  }

  const queryVec = await aiProvider.embedQuery(params.query);
  const vectorSql = toVectorSql(queryVec);

  const docFilter = params.documentId
    ? Prisma.sql`AND d."id" = ${params.documentId}`
    : Prisma.empty;
  const folderFilter = params.folderId
    ? Prisma.sql`AND d."folderId" = ${params.folderId}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<RawVectorRow[]>(Prisma.sql`
    SELECT
      c."documentId" AS "documentId",
      d."title" AS "documentTitle",
      c."pageNumber" AS "pageNumber",
      c."content" AS "content",
      1 - (c."embedding" <=> ${vectorSql}::vector) AS "similarity"
    FROM "DocumentChunk" c
    INNER JOIN "Document" d ON d."id" = c."documentId"
    WHERE c."userId" = ${params.userId}
      AND d."userId" = ${params.userId}
      AND d."status" = 'COMPLETED'
      AND c."embedding" IS NOT NULL
      ${docFilter}
      ${folderFilter}
    ORDER BY c."embedding" <=> ${vectorSql}::vector ASC
    LIMIT ${params.limit}
  `);

  const deduped = new Map<string, SearchResultDto>();
  for (const row of rows) {
    const key = `${row.documentId}:${row.pageNumber}`;
    if (!deduped.has(key)) {
      deduped.set(key, {
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        pageNumber: row.pageNumber,
        snippet: buildSnippet(row.content, params.query),
        score: Number(row.similarity),
        matchType: 'semantic',
      });
    }
  }

  return [...deduped.values()].slice(0, params.limit);
}

export async function searchDocuments(params: {
  userId: string;
  q: string;
  mode: SearchMode;
  documentId?: string;
  folderId?: string;
  limit: number;
}): Promise<SearchResultDto[]> {
  if (params.mode === 'fulltext') {
    return runFullTextSearch({
      userId: params.userId,
      query: params.q,
      documentId: params.documentId,
      folderId: params.folderId,
      limit: params.limit,
    });
  }

  if (params.mode === 'semantic') {
    return runSemanticSearch({
      userId: params.userId,
      query: params.q,
      documentId: params.documentId,
      folderId: params.folderId,
      limit: params.limit,
    });
  }

  const [ftsResults, vectorResults] = await Promise.all([
    runFullTextSearch({
      userId: params.userId,
      query: params.q,
      documentId: params.documentId,
      folderId: params.folderId,
      limit: params.limit,
    }),
    runSemanticSearch({
      userId: params.userId,
      query: params.q,
      documentId: params.documentId,
      folderId: params.folderId,
      limit: params.limit,
    }).catch(() => []),
  ]);

  return mergeHybridResults(ftsResults, vectorResults, params.limit);
}
