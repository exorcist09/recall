'use client';

import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { formatBytes } from '@recall/shared';
import type { DocumentDto, DocumentStatus } from '@recall/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCreateBookmark, useDeleteBookmarkByDocument } from '@/hooks/useBookmarks';
import { useDeleteDocument, useReprocessDocument } from '@/hooks/useDocuments';

function StatusBadge({ status }: { status: DocumentStatus }) {
  if (status === 'COMPLETED') {
    return (
      <Badge variant="accent">
        <CheckCircle2 className="h-3 w-3" /> Indexed
      </Badge>
    );
  }
  if (status === 'PROCESSING') {
    return (
      <Badge variant="warning">
        <Loader2 className="h-3 w-3 animate-spin" /> OCR running
      </Badge>
    );
  }
  if (status === 'FAILED') {
    return (
      <Badge variant="danger">
        <AlertCircle className="h-3 w-3" /> Failed
      </Badge>
    );
  }
  return (
    <Badge>
      <Clock className="h-3 w-3" /> Queued
    </Badge>
  );
}

export function DocumentList({
  documents,
  isLoading,
  onUploadClick,
}: {
  documents: DocumentDto[];
  isLoading: boolean;
  onUploadClick: () => void;
}) {
  const deleteDoc = useDeleteDocument();
  const reprocess = useReprocessDocument();
  const bookmark = useCreateBookmark();
  const unbookmark = useDeleteBookmarkByDocument();

  if (isLoading) {
    return (
      <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading documents">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div
        role="status"
        className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center"
      >
        <FileText className="h-10 w-10 text-muted" />
        <h3 className="mt-3 text-sm font-semibold text-ink">No documents yet</h3>
        <p className="mt-1 max-w-sm text-sm text-muted">
          Upload a scanned PDF to extract page text via OCR and unlock search and AI citations.
        </p>
        <Button className="mt-4" onClick={onUploadClick}>
          Upload PDF
        </Button>
      </div>
    );
  }

  return (
    <ul role="list" className="divide-y divide-border rounded-lg border border-border bg-surface">
      {documents.map((doc) => (
        <li
          key={doc.id}
          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/documents/${doc.id}`}
                className="truncate text-sm font-semibold text-ink hover:text-accent hover:underline"
              >
                {doc.title}
              </Link>
              <StatusBadge status={doc.status} />
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{formatBytes(doc.fileSize)}</span>
              <span>{doc.pageCount > 0 ? `${doc.pageCount} pages` : 'Pending page count'}</span>
              {doc.folder && <span>Folder: {doc.folder.name}</span>}
              <span>Added {new Date(doc.createdAt).toLocaleDateString()}</span>
            </div>

            {doc.errorMessage && (
              <p className="text-xs text-danger">Error: {doc.errorMessage}</p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/documents/${doc.id}`}>Open</Link>
            </Button>

            {(doc.status === 'FAILED' || doc.status === 'PENDING') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => reprocess.mutate(doc.id)}
                disabled={reprocess.isPending}
                aria-label={doc.status === 'PENDING' ? `Process ${doc.title}` : `Reprocess ${doc.title}`}
                title={doc.status === 'PENDING' ? 'Run OCR & index' : 'Retry OCR & index'}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (doc.isBookmarked) {
                  unbookmark.mutate(doc.id);
                } else {
                  bookmark.mutate({ documentId: doc.id, documentTitle: doc.title });
                }
              }}
              aria-label={doc.isBookmarked ? `Remove bookmark for ${doc.title}` : `Bookmark ${doc.title}`}
              title={doc.isBookmarked ? 'Remove bookmark' : 'Bookmark document'}
            >
              <Bookmark
                className={`h-4 w-4 ${doc.isBookmarked ? 'fill-accent text-accent' : 'text-muted'}`}
              />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => deleteDoc.mutate(doc.id)}
              disabled={deleteDoc.isPending && deleteDoc.variables === doc.id}
              aria-label={`Delete ${doc.title}`}
              title="Delete document"
            >
              {deleteDoc.isPending && deleteDoc.variables === doc.id ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted" />
              ) : (
                <Trash2 className="h-4 w-4 text-muted hover:text-danger" />
              )}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
