'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnnotationDto, BookmarkDto, DocumentDetailDto, DocumentDto } from '@recall/types';
import type { UpdateDocumentInput } from '@recall/validators';
import { apiRequest } from '@/lib/api';

export function useDocuments(filters: { folderId?: string | null; q?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.folderId) params.set('folderId', filters.folderId);
  if (filters.q) params.set('q', filters.q);
  const qs = params.toString();

  return useQuery({
    queryKey: ['documents', filters],
    queryFn: async () => {
      const res = await apiRequest<{ documents: DocumentDto[] }>(`/documents${qs ? `?${qs}` : ''}`);
      return res.documents;
    },
    refetchInterval: (query) => {
      const docs = query.state.data;
      const hasActive = docs?.some((d) => d.status === 'PENDING' || d.status === 'PROCESSING');
      return hasActive ? 3000 : false;
    },
  });
}

export function useDocumentDetail(documentId: string) {
  return useQuery({
    queryKey: ['document', documentId],
    queryFn: async () => {
      const res = await apiRequest<{ document: DocumentDetailDto }>(`/documents/${documentId}`);
      return res.document;
    },
    enabled: Boolean(documentId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'PENDING' || status === 'PROCESSING' ? 3000 : false;
    },
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      file: File;
      title?: string;
      folderId?: string | null;
      process?: boolean;
    }) => {
      const form = new FormData();
      form.append('file', input.file);
      if (input.title?.trim()) form.append('title', input.title.trim());
      if (input.folderId) form.append('folderId', input.folderId);
      if (input.process === false) form.append('process', 'false');

      const res = await apiRequest<{ document: DocumentDto }>('/documents/upload', {
        method: 'POST',
        body: form,
      });
      return res.document;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
    },
  });
}

export function useUpdateDocument(documentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateDocumentInput) =>
      apiRequest<{ document: DocumentDto }>(`/documents/${documentId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['document', documentId] });
    },
  });
}

export function useReprocessDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      apiRequest<{ document: DocumentDto }>(`/documents/${documentId}/reprocess`, {
        method: 'POST',
      }),
    onSuccess: (_data, documentId) => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['document', documentId] });
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      apiRequest<{ ok: boolean }>(`/documents/${documentId}`, { method: 'DELETE' }),
    onMutate: async (documentId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['documents'] }),
        queryClient.cancelQueries({ queryKey: ['bookmarks'] }),
      ]);
      const prevDocuments = queryClient.getQueriesData<DocumentDto[]>({ queryKey: ['documents'] });
      const prevBookmarks = queryClient.getQueryData<BookmarkDto[]>(['bookmarks']);

      queryClient.setQueriesData<DocumentDto[]>({ queryKey: ['documents'] }, (old) =>
        old?.filter((d) => d.id !== documentId),
      );
      queryClient.setQueryData<BookmarkDto[]>(['bookmarks'], (old) =>
        old?.filter((b) => b.documentId !== documentId),
      );
      return { prevDocuments, prevBookmarks };
    },
    onError: (_err, _documentId, context) => {
      if (context?.prevDocuments) {
        for (const [key, data] of context.prevDocuments) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.prevBookmarks) {
        queryClient.setQueryData(['bookmarks'], context.prevBookmarks);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
    },
  });
}

export function useAnnotations(documentId: string, pageNumber?: number) {
  const qs = pageNumber ? `?pageNumber=${pageNumber}` : '';
  return useQuery({
    queryKey: ['annotations', documentId, pageNumber],
    queryFn: async () => {
      const res = await apiRequest<{ annotations: AnnotationDto[] }>(
        `/documents/${documentId}/annotations${qs}`,
      );
      return res.annotations;
    },
    enabled: Boolean(documentId),
  });
}

export function useCreateAnnotation(documentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { pageNumber: number; content: string; highlightText?: string }) =>
      apiRequest<{ annotation: AnnotationDto }>(`/documents/${documentId}/annotations`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['annotations', documentId] });
    },
  });
}

export function useDeleteAnnotation(documentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (annotationId: string) =>
      apiRequest<{ ok: boolean }>(`/documents/${documentId}/annotations/${annotationId}`, {
        method: 'DELETE',
      }),
    onMutate: async (annotationId) => {
      await queryClient.cancelQueries({ queryKey: ['annotations', documentId] });
      const prevAnnotations = queryClient.getQueriesData<AnnotationDto[]>({
        queryKey: ['annotations', documentId],
      });
      queryClient.setQueriesData<AnnotationDto[]>(
        { queryKey: ['annotations', documentId] },
        (old) => old?.filter((a) => a.id !== annotationId),
      );
      return { prevAnnotations };
    },
    onError: (_err, _annotationId, context) => {
      if (context?.prevAnnotations) {
        for (const [key, data] of context.prevAnnotations) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['annotations', documentId] });
    },
  });
}
