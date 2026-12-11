'use client';

import { ArrowLeft, Bookmark, Loader2, MessageSquare, StickyNote, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type { CitationDto } from '@recall/types';
import { AiMarkdown } from '@/components/AiMarkdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAskAssistant } from '@/hooks/useAi';
import { useCreateBookmark, useDeleteBookmarkByDocument } from '@/hooks/useBookmarks';
import {
  useAnnotations,
  useCreateAnnotation,
  useDeleteAnnotation,
  useDocumentDetail,
} from '@/hooks/useDocuments';
import { PdfViewer } from './PdfViewer';

export function DocumentWorkspace({
  documentId,
  initialPage = 1,
}: {
  documentId: string;
  initialPage?: number;
}) {
  const { data: doc, isLoading, error } = useDocumentDetail(documentId);
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage));
  const [sideTab, setSideTab] = useState<'notes' | 'ai' | 'ocr'>('notes');
  const [noteInput, setNoteInput] = useState('');
  const [question, setQuestion] = useState('');
  const [askedQuestion, setAskedQuestion] = useState<string | null>(null);
  const [docAnswer, setDocAnswer] = useState<string | null>(null);
  const [docCitations, setDocCitations] = useState<CitationDto[]>([]);
  const [docConversationId, setDocConversationId] = useState<string | undefined>(undefined);

  const annotations = useAnnotations(documentId, pageNumber);
  const createAnnotation = useCreateAnnotation(documentId);
  const deleteAnnotation = useDeleteAnnotation(documentId);
  const bookmark = useCreateBookmark();
  const unbookmark = useDeleteBookmarkByDocument();
  const askAi = useAskAssistant();

  if (isLoading) {
    return (
      <div className="flex h-screen flex-col bg-canvas" role="status" aria-busy="true" aria-label="Loading document">
        <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-md" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-20 rounded-md" />
            <Skeleton className="h-8 w-32 rounded-md" />
          </div>
        </header>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-12">
          <section className="flex h-[60vh] flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface lg:col-span-8 lg:h-full">
            <Loader2 className="h-7 w-7 animate-spin text-accent" />
            <p className="text-sm font-medium text-ink">Loading document...</p>
            <p className="text-xs text-muted">Fetching PDF and extracted page data</p>
          </section>

          <aside className="flex h-full flex-col rounded-lg border border-border bg-surface p-4 lg:col-span-4">
            <div className="flex gap-2 border-b border-border pb-3">
              <Skeleton className="h-6 flex-1" />
              <Skeleton className="h-6 flex-1" />
              <Skeleton className="h-6 flex-1" />
            </div>
            <div className="mt-4 space-y-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <p className="text-sm text-danger">Unable to load this document.</p>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/">Back to workspace</Link>
        </Button>
      </div>
    );
  }

  const currentPage = doc.pages.find((p) => p.pageNumber === pageNumber);

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || createAnnotation.isPending) return;
    await createAnnotation.mutateAsync({ pageNumber, content: noteInput.trim() });
    setNoteInput('');
  };

  const handleAskDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (askAi.isPending) return;
    const trimmed = question.trim();
    if (!trimmed) return;
    setQuestion('');
    setAskedQuestion(trimmed);
    setDocAnswer(null);
    try {
      const res = await askAi.mutateAsync({
        question: trimmed,
        documentId,
        conversationId: docConversationId,
      });
      setDocConversationId(res.conversationId);
      setDocAnswer(res.assistantMessage.content);
      setDocCitations(res.assistantMessage.citations);
    } catch {
      setQuestion(trimmed);
    }
  };

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon" asChild aria-label="Back to workspace">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-ink">{doc.title}</h1>
            <p className="text-xs text-muted">
              {doc.pageCount || '?'} pages · Status: {doc.status}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={doc.status === 'COMPLETED' ? 'accent' : 'default'}>{doc.status}</Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (doc.isBookmarked) {
                unbookmark.mutate(doc.id);
              } else {
                bookmark.mutate({
                  documentId: doc.id,
                  pageNumber,
                  label: `${doc.title} (p. ${pageNumber})`,
                  documentTitle: doc.title,
                });
              }
            }}
          >
            <Bookmark className={`h-3.5 w-3.5 ${doc.isBookmarked ? 'fill-accent text-accent' : ''}`} />
            {doc.isBookmarked ? 'Bookmarked' : `Bookmark page ${pageNumber}`}
          </Button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-12">
        <section className="h-[60vh] min-h-0 min-w-0 lg:col-span-8 lg:h-full">
          <PdfViewer
            signedUrl={doc.signedUrl}
            previewUrl={currentPage?.previewUrl}
            pageNumber={pageNumber}
            totalPages={doc.pageCount}
            onPageChange={setPageNumber}
          />
        </section>

        <aside className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface lg:col-span-4">
          <div className="flex border-b border-border" role="tablist">
            {[
              { id: 'notes', label: 'Notes' },
              { id: 'ai', label: 'Ask Doc' },
              { id: 'ocr', label: 'OCR Text' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={sideTab === tab.id}
                onClick={() => setSideTab(tab.id as typeof sideTab)}
                className={`flex-1 px-3 py-2.5 text-xs font-medium transition-colors ${
                  sideTab === tab.id
                    ? 'border-b-2 border-accent text-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-auto p-4">
            {sideTab === 'ocr' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">
                  Extracted text for page {pageNumber}
                  {currentPage?.ocrConfidence != null
                    ? ` (${Math.round(currentPage.ocrConfidence)}% confidence)`
                    : ''}
                </p>
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink">
                  {currentPage?.ocrText || 'No OCR text available yet for this page.'}
                </pre>
              </div>
            )}

            {sideTab === 'notes' && (
              <div className="space-y-4">
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <Input
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={`Add note on page ${pageNumber}...`}
                    aria-label="Page annotation"
                    disabled={createAnnotation.isPending}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createAnnotation.isPending || !noteInput.trim()}
                  >
                    {createAnnotation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                      </>
                    ) : (
                      <>
                        <StickyNote className="h-3.5 w-3.5" /> Save
                      </>
                    )}
                  </Button>
                </form>

                <ul className="space-y-2">
                  {(annotations.data ?? []).map((note) => (
                    <li
                      key={note.id}
                      className="flex items-start justify-between gap-2 rounded-md border border-border bg-canvas p-3 text-xs"
                    >
                      <p className="text-ink">{note.content}</p>
                      <button
                        onClick={() => deleteAnnotation.mutate(note.id)}
                        disabled={deleteAnnotation.isPending && deleteAnnotation.variables === note.id}
                        aria-label="Delete note"
                        className="text-muted hover:text-danger disabled:opacity-50"
                      >
                        {deleteAnnotation.isPending && deleteAnnotation.variables === note.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </li>
                  ))}
                  {annotations.data?.length === 0 && (
                    <p className="text-xs text-muted">No notes on page {pageNumber} yet.</p>
                  )}
                </ul>
              </div>
            )}

            {sideTab === 'ai' && (
              <div className="space-y-4">
                <form onSubmit={handleAskDoc} className="space-y-2">
                  <Input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a question about this PDF..."
                    aria-label="Ask AI about document"
                    disabled={askAi.isPending}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={askAi.isPending || !question.trim()}
                  >
                    {askAi.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5" />
                    )}
                    {askAi.isPending ? 'Thinking...' : 'Ask about this document'}
                  </Button>
                </form>

                {askAi.error && (
                  <p role="alert" className="rounded-md border border-red-500/30 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                    {askAi.error instanceof Error ? askAi.error.message : 'Failed to ask about this document'}
                  </p>
                )}

                {askedQuestion && (
                  <div className="rounded-md border border-accent/40 bg-accent/15 p-3 text-xs text-ink">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      You
                    </p>
                    <p className="whitespace-pre-wrap">{askedQuestion}</p>
                  </div>
                )}

                {askAi.isPending && (
                  <Card role="status" aria-live="polite">
                    <CardContent className="space-y-2.5 pt-4">
                      <div className="flex items-center gap-2 text-xs text-muted">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                        Analyzing document and generating answer...
                      </div>
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-5/6" />
                      <Skeleton className="h-3 w-2/3" />
                    </CardContent>
                  </Card>
                )}

                {docAnswer && !askAi.isPending && (
                  <Card>
                    <CardContent className="pt-4">
                      <AiMarkdown content={docAnswer} citations={docCitations} hideInlineCitations />
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
