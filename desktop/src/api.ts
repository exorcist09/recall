import type {
  AppSettings,
  AppStats,
  CollectionItem,
  DocumentItem,
  PageDetail,
  RAGResponse,
  SearchMode,
  SearchResult,
} from './types';

let cachedBaseUrl: string | null = null;

declare global {
  interface Window {
    recallAPI?: {
      getBackendUrl: () => Promise<string>;
      openFileDialog: () => Promise<string[]>;
      openFolderDialog: () => Promise<string[]>;
    };
  }
}

export async function getBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  if (window.recallAPI) {
    cachedBaseUrl = await window.recallAPI.getBackendUrl();
  } else {
    cachedBaseUrl = 'http://127.0.0.1:47821/api/v1';
  }
  return cachedBaseUrl;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await getBaseUrl();
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; db_ready: boolean; vector_count: number }>('/health'),
  stats: () => request<AppStats>('/stats'),

  listDocuments: (params?: { collection_id?: number; status?: string; file_type?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.collection_id) qs.set('collection_id', String(params.collection_id));
    if (params?.status) qs.set('status', params.status);
    if (params?.file_type) qs.set('file_type', params.file_type);
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<{ documents: DocumentItem[] }>(`/documents${q ? `?${q}` : ''}`);
  },

  getDocument: (id: number, open = false) =>
    request<DocumentItem & { pages: PageDetail[] }>(`/documents/${id}${open ? '?open=true' : ''}`),

  getPage: (docId: number, pageNumber: number) =>
    request<PageDetail>(`/documents/${docId}/pages/${pageNumber}`),

  importPaths: (paths: string[], collectionId?: number | null) =>
    request<{ imported: DocumentItem[]; updated: DocumentItem[]; skipped_duplicates: string[]; errors: Array<{ path: string; error: string }> }>(
      '/documents/import',
      { method: 'POST', body: JSON.stringify({ paths, collection_id: collectionId ?? null }) }
    ),

  importFiles: async (files: FileList | File[], collectionId?: number | null) => {
    const form = new FormData();
    Array.from(files).forEach((f) => form.append('files', f));
    if (collectionId) form.append('collection_id', String(collectionId));
    return request<{ imported: DocumentItem[]; updated: DocumentItem[]; skipped_duplicates: string[]; errors: Array<{ path: string; error: string }> }>(
      '/documents/import',
      { method: 'POST', body: form }
    );
  },

  updateDocument: (id: number, patch: { collection_id?: number | null; tags?: string[] }) =>
    request<DocumentItem>(`/documents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  reprocessDocument: (id: number) =>
    request<DocumentItem>(`/documents/${id}/reprocess`, { method: 'POST' }),

  deleteDocument: (id: number) =>
    request<{ deleted: boolean }>(`/documents/${id}`, { method: 'DELETE' }),

  search: (
    query: string,
    mode: SearchMode,
    limit = 25,
    filters?: { collection_id?: number; file_type?: string; document_id?: number; status?: string }
  ) =>
    request<{ query: string; mode: SearchMode; total: number; results: SearchResult[] }>('/search', {
      method: 'POST',
      body: JSON.stringify({ query, mode, limit, filters }),
    }),

  listCollections: () => request<{ collections: CollectionItem[] }>('/collections'),
  createCollection: (name: string, description = '') =>
    request<CollectionItem>('/collections', { method: 'POST', body: JSON.stringify({ name, description }) }),
  deleteCollection: (id: number) =>
    request<{ deleted: boolean }>(`/collections/${id}`, { method: 'DELETE' }),

  assistantStatus: () =>
    request<{ provider: string; model: string; available: boolean; message: string }>('/assistant/status'),

  askAssistant: (question: string, history: Array<{ role: 'user' | 'assistant'; content: string }>, collectionId?: number) =>
    request<RAGResponse>('/assistant/query', {
      method: 'POST',
      body: JSON.stringify({ question, history, collection_id: collectionId }),
    }),

  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
  reindexAll: () => request<{ queued: number }>('/settings/reindex', { method: 'POST' }),
};
