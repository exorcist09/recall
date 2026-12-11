'use client';

import { useQuery } from '@tanstack/react-query';
import type { DashboardStatsDto, SearchMode, SearchResultDto } from '@recall/types';
import { apiRequest } from '@/lib/api';

export function useSearchDocuments(params: {
  q: string;
  mode: SearchMode;
  documentId?: string;
  folderId?: string | null;
}) {
  const trimmed = params.q.trim();
  const qs = new URLSearchParams({
    q: trimmed,
    mode: params.mode,
    limit: '25',
  });
  if (params.documentId) qs.set('documentId', params.documentId);
  if (params.folderId) qs.set('folderId', params.folderId);

  return useQuery({
    queryKey: ['search', trimmed, params.mode, params.documentId, params.folderId],
    queryFn: async () => {
      const res = await apiRequest<{ results: SearchResultDto[] }>(`/search?${qs.toString()}`);
      return res.results;
    },
    enabled: trimmed.length >= 2,
  });
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const res = await apiRequest<{ stats: DashboardStatsDto }>('/dashboard');
      return res.stats;
    },
  });
}
