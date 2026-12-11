'use client';

import { FileText, Loader2, MessageSquarePlus, Send, Sparkles, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AiMarkdown } from '@/components/AiMarkdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useAskAssistant,
  useConversationDetail,
  useConversations,
  useDeleteConversation,
} from '@/hooks/useAi';
import { ApiClientError } from '@/lib/api';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function AiAssistantPanel() {
  const { activeConversationId, setActiveConversationId } = useWorkspaceStore();
  const conversations = useConversations();
  const detail = useConversationDetail(activeConversationId);
  const ask = useAskAssistant();
  const deleteConv = useDeleteConversation();

  const [question, setQuestion] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const messages = detail.data?.messages ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pendingQuestion]);

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    if (ask.isPending) return;
    const trimmed = question.trim();
    if (!trimmed) return;

    setQuestion('');
    setPendingQuestion(trimmed);

    try {
      const res = await ask.mutateAsync({
        question: trimmed,
        conversationId: activeConversationId ?? undefined,
      });
      setActiveConversationId(res.conversationId);
    } catch {
      setQuestion(trimmed);
    } finally {
      setPendingQuestion(null);
    }
  };

  const askError =
    ask.error instanceof ApiClientError
      ? ask.error.message
      : ask.error
        ? 'Failed to query AI assistant.'
        : null;

  const hasVisibleMessages =
    (Boolean(activeConversationId) && messages.length > 0) || pendingQuestion !== null;

  return (
    <div className="grid h-[calc(100vh-8.5rem)] min-h-[28rem] grid-cols-1 gap-4 lg:grid-cols-12">
      <aside className="flex min-h-0 flex-col rounded-lg border border-border bg-surface lg:col-span-4">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Conversations
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPendingQuestion(null);
              setActiveConversationId(null);
            }}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> New
          </Button>
        </div>

        <ul className="flex-1 divide-y divide-border overflow-auto">
          {(conversations.data ?? []).map((conv) => (
            <li
              key={conv.id}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs transition-colors ${
                activeConversationId === conv.id ? 'bg-subtle font-semibold' : 'hover:bg-canvas/70'
              }`}
            >
              <button
                onClick={() => setActiveConversationId(conv.id)}
                className="min-w-0 flex-1 text-left text-ink"
              >
                <p className="truncate">{conv.title}</p>
                {conv.documentId && (
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-normal text-teal-300">
                    <FileText className="h-3 w-3 shrink-0" />
                    <span className="truncate">{conv.documentTitle ?? 'Document'}</span>
                  </p>
                )}
              </button>
              <button
                onClick={() => {
                  if (activeConversationId === conv.id) setActiveConversationId(null);
                  deleteConv.mutate(conv.id);
                }}
                disabled={deleteConv.isPending && deleteConv.variables === conv.id}
                aria-label={`Delete conversation ${conv.title}`}
                className="text-muted hover:text-danger disabled:opacity-50"
              >
                {deleteConv.isPending && deleteConv.variables === conv.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </button>
            </li>
          ))}
          {conversations.data?.length === 0 && (
            <li className="p-4 text-xs text-muted">No conversations yet. Ask a question below.</li>
          )}
        </ul>
      </aside>

      <section className="flex min-h-0 flex-col rounded-lg border border-border bg-surface lg:col-span-8">
        {detail.data?.documentId && (
          <div className="flex items-center justify-between gap-2 border-b border-border bg-subtle/40 px-4 py-2 text-xs">
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              <FileText className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="shrink-0">Asked in document:</span>
              <Link
                href={`/documents/${detail.data.documentId}`}
                className="truncate font-medium text-ink hover:text-accent hover:underline"
              >
                {detail.data.documentTitle ?? 'View document'}
              </Link>
            </span>
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-auto p-4">
          {detail.isLoading && activeConversationId && !pendingQuestion ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              Loading conversation...
            </div>
          ) : !hasVisibleMessages ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full  text-accent ">
                <Sparkles className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-ink">Ask Recall Assistant</p>
              <p className="mt-1 max-w-md text-xs text-muted">
                Questions are answered using pgvector retrieval across your indexed PDFs with clickable page citations.
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg border p-3.5 text-sm ${
                    msg.role === 'USER'
                      ? 'ml-auto max-w-[85%] border-accent/40 bg-accent/15 text-ink'
                      : 'mr-auto max-w-[95%] border-border bg-canvas text-ink'
                  }`}
                >
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {msg.role === 'USER' ? 'You' : 'Recall Assistant'}
                  </p>
                  {msg.role === 'ASSISTANT' ? (
                    <AiMarkdown content={msg.content} citations={msg.citations} />
                  ) : (
                    <div className="whitespace-pre-wrap text-xs leading-relaxed">{msg.content}</div>
                  )}

                  {msg.citations.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-2">
                      {msg.citations.map((cite, idx) => (
                        <Link
                          key={`${cite.documentId}-${cite.pageNumber}-${idx}`}
                          href={`/documents/${cite.documentId}?page=${cite.pageNumber}`}
                        >
                          <Badge variant="accent" className="hover:opacity-80">
                            [{idx + 1}] {cite.documentTitle} · p. {cite.pageNumber}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {pendingQuestion && (
                <>
                  <div className="ml-auto max-w-[85%] rounded-lg border border-accent/40 bg-accent/15 p-3.5 text-sm text-ink">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                      You
                    </p>
                    <div className="whitespace-pre-wrap text-xs leading-relaxed">
                      {pendingQuestion}
                    </div>
                  </div>

                  <div
                    role="status"
                    aria-live="polite"
                    className="mr-auto w-full max-w-[95%] space-y-2 rounded-lg border border-border bg-canvas p-3.5 text-sm text-ink"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Recall Assistant
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                      Searching indexed documents and generating answer...
                    </div>
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-4/5" />
                  </div>
                </>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {askError && (
          <div
            className="border-t border-red-500/30 bg-red-950/50 px-4 py-2 text-xs text-red-300"
            role="alert"
          >
            {askError}
          </div>
        )}

        <form onSubmit={handleAsk} className="flex gap-2 border-t border-border p-3">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question across your library..."
            aria-label="Question for Recall Assistant"
            disabled={ask.isPending}
          />
          <Button type="submit" disabled={ask.isPending || !question.trim()}>
            {ask.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {ask.isPending ? 'Thinking...' : 'Ask'}
          </Button>
        </form>
      </section>
    </div>
  );
}
