'use client';

import { FileSearch, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { SearchMode } from '@recall/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSearchDocuments } from '@/hooks/useSearch';

export function SearchPanel({ folderId }: { folderId: string | null }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('hybrid');
  const { data: results = [], isLoading, isFetching } = useSearchDocuments({
    q: query,
    mode,
    folderId,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search inside scanned PDFs (keywords or natural language)..."
            aria-label="Search documents"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-1">
          {(['hybrid', 'fulltext', 'semantic'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                mode === m ? 'bg-accent text-accent-foreground' : 'text-muted hover:text-ink'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {query.trim().length < 2 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
          <FileSearch className="mx-auto h-9 w-9 text-muted" />
          <p className="mt-2 text-sm font-medium text-ink">Search across every OCR page</p>
          <p className="mt-1 text-xs text-muted">
            Type at least 2 characters to run PostgreSQL full-text and pgvector semantic search.
          </p>
        </div>
      ) : isLoading || isFetching ? (
        <div className="space-y-3" role="status" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : results.length === 0 ? (
        <div role="status" className="rounded-lg border border-border bg-surface p-8 text-center">
          <p className="text-sm font-medium text-ink">No matching pages found</p>
          <p className="mt-1 text-xs text-muted">Try another phrase or switch search mode.</p>
        </div>
      ) : (
        <ul role="list" className="space-y-3">
          {results.map((hit) => (
            <li key={`${hit.documentId}-${hit.pageNumber}`}>
              <Link href={`/documents/${hit.documentId}?page=${hit.pageNumber}`}>
                <Card className="transition-colors hover:border-accent">
                  <CardContent className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{hit.documentTitle}</span>
                        <Badge variant="accent">Page {hit.pageNumber}</Badge>
                        <Badge>{hit.matchType}</Badge>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                        Open page <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted">{hit.snippet}</p>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
