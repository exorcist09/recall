'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookmarkDto, DocumentDetailDto, DocumentDto } from '@recall/types';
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
    mutationFn: (input: {
      documentId: string;
      pageNumber?: number | null;
      label?: string | null;
      documentTitle?: string;
    }) =>
      apiRequest<{ bookmark: BookmarkDto }>('/bookmarks', {
        method: 'POST',
        body: JSON.stringify({
          documentId: input.documentId,
          pageNumber: input.pageNumber,
          label: input.label,
        }),
      }),
    onMutate: async (input) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['bookmarks'] }),
        queryClient.cancelQueries({ queryKey: ['documents'] }),
      ]);

      const prevBookmarks = queryClient.getQueryData<BookmarkDto[]>(['bookmarks']);
      const prevDocuments = queryClient.getQueriesData<DocumentDto[]>({ queryKey: ['documents'] });
      const prevDetail = queryClient.getQueryData<DocumentDetailDto>(['document', input.documentId]);

      const optimisticId = `temp-bm-${Date.now()}`;
      const optimistic: BookmarkDto = {
        id: optimisticId,
        documentId: input.documentId,
        pageNumber: input.pageNumber ?? null,
        label: input.label ?? null,
        documentTitle: input.documentTitle ?? prevDetail?.title ?? 'Document',
        createdAt: new Date().toISOString(),
      };

      queryClient.setQueryData<BookmarkDto[]>(['bookmarks'], (old = []) =>
        old.some((b) => b.documentId === input.documentId) ? old : [optimistic, ...old],
      );
      queryClient.setQueriesData<DocumentDto[]>({ queryKey: ['documents'] }, (old) =>
        old?.map((d) => (d.id === input.documentId ? { ...d, isBookmarked: true } : d)),
      );
      if (prevDetail) {
        queryClient.setQueryData<DocumentDetailDto>(['document', input.documentId], {
          ...prevDetail,
          isBookmarked: true,
        });
      }

      return { prevBookmarks, prevDocuments, prevDetail, optimisticId };
    },
    onError: (_err, input, context) => {
      if (context?.prevBookmarks) {
        queryClient.setQueryData(['bookmarks'], context.prevBookmarks);
      }
      if (context?.prevDocuments) {
        for (const [key, data] of context.prevDocuments) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.prevDetail) {
        queryClient.setQueryData(['document', input.documentId], context.prevDetail);
      }
    },
    onSuccess: (data, _input, context) => {
      queryClient.setQueryData<BookmarkDto[]>(['bookmarks'], (old = []) => {
        const hasReal = old.some((b) => b.id === data.bookmark.id);
        if (hasReal) return old.filter((b) => b.id !== context?.optimisticId);
        return old.map((b) => (b.id === context?.optimisticId ? data.bookmark : b));
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookmarkId: string) =>
      apiRequest<{ ok: boolean }>(`/bookmarks/${bookmarkId}`, { method: 'DELETE' }),
    onMutate: async (bookmarkId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['bookmarks'] }),
        queryClient.cancelQueries({ queryKey: ['documents'] }),
      ]);

      const prevBookmarks = queryClient.getQueryData<BookmarkDto[]>(['bookmarks']);
      const removed = prevBookmarks?.find((b) => b.id === bookmarkId);
      const prevDocuments = queryClient.getQueriesData<DocumentDto[]>({ queryKey: ['documents'] });

      queryClient.setQueryData<BookmarkDto[]>(['bookmarks'], (old = []) =>
        old.filter((b) => b.id !== bookmarkId),
      );
      if (removed) {
        queryClient.setQueriesData<DocumentDto[]>({ queryKey: ['documents'] }, (old) =>
          old?.map((d) => (d.id === removed.documentId ? { ...d, isBookmarked: false } : d)),
        );
      }

      return { prevBookmarks, prevDocuments };
    },
    onError: (_err, _bookmarkId, context) => {
      if (context?.prevBookmarks) {
        queryClient.setQueryData(['bookmarks'], context.prevBookmarks);
      }
      if (context?.prevDocuments) {
        for (const [key, data] of context.prevDocuments) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteBookmarkByDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      apiRequest<{ ok: boolean }>(`/bookmarks/document/${documentId}`, { method: 'DELETE' }),
    onMutate: async (documentId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['bookmarks'] }),
        queryClient.cancelQueries({ queryKey: ['documents'] }),
      ]);

      const prevBookmarks = queryClient.getQueryData<BookmarkDto[]>(['bookmarks']);
      const prevDocuments = queryClient.getQueriesData<DocumentDto[]>({ queryKey: ['documents'] });
      const prevDetail = queryClient.getQueryData<DocumentDetailDto>(['document', documentId]);

      queryClient.setQueryData<BookmarkDto[]>(['bookmarks'], (old = []) =>
        old.filter((b) => b.documentId !== documentId),
      );
      queryClient.setQueriesData<DocumentDto[]>({ queryKey: ['documents'] }, (old) =>
        old?.map((d) => (d.id === documentId ? { ...d, isBookmarked: false } : d)),
      );
      if (prevDetail) {
        queryClient.setQueryData<DocumentDetailDto>(['document', documentId], {
          ...prevDetail,
          isBookmarked: false,
        });
      }

      return { prevBookmarks, prevDocuments, prevDetail };
    },
    onError: (_err, documentId, context) => {
      if (context?.prevBookmarks) {
        queryClient.setQueryData(['bookmarks'], context.prevBookmarks);
      }
      if (context?.prevDocuments) {
        for (const [key, data] of context.prevDocuments) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.prevDetail) {
        queryClient.setQueryData(['document', documentId], context.prevDetail);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
