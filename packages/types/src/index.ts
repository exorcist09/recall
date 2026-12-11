export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface FolderDto {
  id: string;
  name: string;
  parentId: string | null;
  documentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagDto {
  id: string;
  name: string;
  color: string;
}

export interface DocumentPageDto {
  id: string;
  documentId: string;
  pageNumber: number;
  width: number | null;
  height: number | null;
  ocrText: string | null;
  ocrConfidence: number | null;
  previewUrl?: string | null;
}

export interface DocumentDto {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  status: DocumentStatus;
  errorMessage: string | null;
  folderId: string | null;
  folder?: FolderDto | null;
  tags?: TagDto[];
  isBookmarked?: boolean;
  createdAt: string;
  updatedAt: string;
  processedAt: string | null;
}

export interface DocumentDetailDto extends DocumentDto {
  signedUrl: string | null;
  pages: DocumentPageDto[];
}

export interface BookmarkDto {
  id: string;
  documentId: string;
  pageNumber: number | null;
  label: string | null;
  documentTitle?: string;
  createdAt: string;
}

export interface AnnotationDto {
  id: string;
  documentId: string;
  pageNumber: number;
  content: string;
  highlightText: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export type SearchMode = 'hybrid' | 'fulltext' | 'semantic';

export interface SearchResultDto {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  snippet: string;
  score: number;
  matchType: 'fulltext' | 'semantic' | 'hybrid';
}

export interface CitationDto {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  excerpt: string;
  score?: number;
}

export interface ChatMessageDto {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  citations: CitationDto[];
  createdAt: string;
}

export interface ConversationDto {
  id: string;
  title: string;
  documentId: string | null;
  documentTitle?: string | null;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessageDto[];
}

export interface DashboardStatsDto {
  totalDocuments: number;
  completedDocuments: number;
  processingDocuments: number;
  failedDocuments: number;
  totalPages: number;
  totalFolders: number;
  totalBookmarks: number;
  recentDocuments: DocumentDto[];
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
