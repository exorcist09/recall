'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FolderDto } from '@recall/types';
import { apiRequest } from '@/lib/api';

export function useFolders() {
  return useQuery({
    queryKey: ['folders'],
    queryFn: async () => {
      const res = await apiRequest<{ folders: FolderDto[] }>('/folders');
      return res.folders;
    },
  });
}

export function useCreateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; parentId?: string | null }) =>
      apiRequest<{ folder: FolderDto }>('/folders', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ['folders'] });
      const previous = queryClient.getQueryData<FolderDto[]>(['folders']);
      const now = new Date().toISOString();
      const optimisticId = `temp-${Date.now()}`;
      const optimistic: FolderDto = {
        id: optimisticId,
        name: input.name,
        parentId: input.parentId ?? null,
        documentCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      queryClient.setQueryData<FolderDto[]>(['folders'], (old = []) =>
        [...old, optimistic].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return { previous, optimisticId };
    },
    onError: (_err, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['folders'], context.previous);
      }
    },
    onSuccess: (data, _input, context) => {
      queryClient.setQueryData<FolderDto[]>(['folders'], (old = []) =>
        old
          .map((f) => (f.id === context?.optimisticId ? data.folder : f))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (folderId: string) =>
      apiRequest<{ ok: boolean }>(`/folders/${folderId}`, { method: 'DELETE' }),
    onMutate: async (folderId) => {
      await queryClient.cancelQueries({ queryKey: ['folders'] });
      const previous = queryClient.getQueryData<FolderDto[]>(['folders']);
      queryClient.setQueryData<FolderDto[]>(['folders'], (old = []) =>
        old.filter((f) => f.id !== folderId),
      );
      return { previous };
    },
    onError: (_err, _folderId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['folders'], context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
