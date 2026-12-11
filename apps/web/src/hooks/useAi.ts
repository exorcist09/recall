'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatMessageDto, ConversationDto } from '@recall/types';
import { apiRequest } from '@/lib/api';

export function useConversations() {
  return useQuery({
    queryKey: ['ai', 'conversations'],
    queryFn: async () => {
      const res = await apiRequest<{ conversations: ConversationDto[] }>('/ai/conversations');
      return res.conversations;
    },
  });
}

export function useConversationDetail(conversationId: string | null) {
  return useQuery({
    queryKey: ['ai', 'conversation', conversationId],
    queryFn: async () => {
      const res = await apiRequest<{ conversation: ConversationDto }>(
        `/ai/conversations/${conversationId}`,
      );
      return res.conversation;
    },
    enabled: Boolean(conversationId),
  });
}

export function useAskAssistant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { question: string; conversationId?: string; documentId?: string }) =>
      apiRequest<{
        conversationId: string;
        userMessage: ChatMessageDto;
        assistantMessage: ChatMessageDto;
      }>('/ai/ask', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (data, variables) => {
      queryClient.setQueryData<ConversationDto>(
        ['ai', 'conversation', data.conversationId],
        (prev) => {
          if (!prev) {
            return {
              id: data.conversationId,
              title: variables.question.slice(0, 80),
              documentId: variables.documentId ?? null,
              createdAt: data.userMessage.createdAt,
              updatedAt: data.assistantMessage.createdAt,
              messages: [data.userMessage, data.assistantMessage],
            };
          }
          return {
            ...prev,
            updatedAt: data.assistantMessage.createdAt,
            messages: [...(prev.messages ?? []), data.userMessage, data.assistantMessage],
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
      void queryClient.invalidateQueries({
        queryKey: ['ai', 'conversation', data.conversationId],
      });
    },
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      apiRequest<{ ok: boolean }>(`/ai/conversations/${conversationId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    },
  });
}
