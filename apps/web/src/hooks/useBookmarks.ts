'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookmarkDto } from '@recall/types';
import { apiRequest } from '@/lib/api';

export function useBookmarks() {
  return useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => {
      const res = await apiRequest<{ bookmarks: BookmarkDto[] }>('/bookmarks');
      return res.bookmarks;
    },
  });
}

export function useCreateBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { documentId: string; pageNumber?: number | null; label?: string | null }) =>
      apiRequest<{ bookmark: BookmarkDto }>('/bookmarks', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookmarkId: string) =>
      apiRequest<{ ok: boolean }>(`/bookmarks/${bookmarkId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
