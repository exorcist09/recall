'use client';

import { MessageSquarePlus, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setQuestion('');
    const res = await ask.mutateAsync({
      question: trimmed,
      conversationId: activeConversationId ?? undefined,
    });
    setActiveConversationId(res.conversationId);
  };

  const askError =
    ask.error instanceof ApiClientError
      ? ask.error.message
      : ask.error
        ? 'Failed to query AI assistant.'
        : null;

  return (
    <div className="grid h-[calc(100vh-11rem)] grid-cols-1 gap-4 lg:grid-cols-12">
      <aside className="flex flex-col rounded-lg border border-border bg-surface lg:col-span-4">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Conversations
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveConversationId(null)}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> New
          </Button>
        </div>

        <ul className="flex-1 divide-y divide-border overflow-auto">
          {(conversations.data ?? []).map((conv) => (
            <li
              key={conv.id}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                activeConversationId === conv.id ? 'bg-subtle font-semibold' : 'hover:bg-canvas'
              }`}
            >
              <button
                onClick={() => setActiveConversationId(conv.id)}
                className="min-w-0 flex-1 truncate text-left text-ink"
              >
                {conv.title}
              </button>
              <button
                onClick={() => {
                  if (activeConversationId === conv.id) setActiveConversationId(null);
                  deleteConv.mutate(conv.id);
                }}
                aria-label={`Delete conversation ${conv.title}`}
                className="text-muted hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
          {conversations.data?.length === 0 && (
            <li className="p-4 text-xs text-muted">No conversations yet. Ask a question below.</li>
          )}
        </ul>
      </aside>

      <section className="flex flex-col rounded-lg border border-border bg-surface lg:col-span-8">
        <div className="flex-1 space-y-4 overflow-auto p-4">
          {!activeConversationId || !detail.data?.messages?.length ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-ink">Ask Recall Assistant</p>
              <p className="mt-1 max-w-md text-xs text-muted">
                Questions are answered using pgvector retrieval across your indexed PDFs with clickable page citations.
              </p>
            </div>
          ) : (
            detail.data.messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-lg border p-3.5 text-sm ${
                  msg.role === 'USER'
                    ? 'ml-auto max-w-[85%] border-teal-200 bg-teal-50/60 text-ink'
                    : 'mr-auto max-w-[95%] border-border bg-canvas text-ink'
                }`}
              >
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  {msg.role === 'USER' ? 'You' : 'Recall Assistant'}
                </p>
                <div className="whitespace-pre-wrap text-xs leading-relaxed">{msg.content}</div>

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
            ))
          )}
        </div>

        {askError && (
          <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800" role="alert">
            {askError}
          </div>
        )}

        <form onSubmit={handleAsk} className="flex gap-2 border-t border-border p-3">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question across your PDF library..."
            aria-label="Question for Recall Assistant"
          />
          <Button type="submit" disabled={ask.isPending || !question.trim()}>
            <Send className="h-4 w-4" />
            {ask.isPending ? 'Asking...' : 'Ask'}
          </Button>
        </form>
      </section>
    </div>
  );
}
