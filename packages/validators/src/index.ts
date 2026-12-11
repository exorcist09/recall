import { z } from 'zod';

const entityIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifier is required')
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

export const createFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required').max(100),
  parentId: z.string().cuid().nullable().optional(),
});

export const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  parentId: z.string().cuid().nullable().optional(),
});

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().cuid().nullable().optional(),
  tagNames: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const createBookmarkSchema = z.object({
  documentId: entityIdSchema,
  pageNumber: z.number().int().min(1).nullable().optional(),
  label: z.string().trim().max(120).nullable().optional(),
});

export const createAnnotationSchema = z.object({
  documentId: entityIdSchema,
  pageNumber: z.number().int().min(1),
  content: z.string().trim().min(1, 'Note cannot be empty').max(2000),
  highlightText: z.string().trim().max(1000).nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query is required').max(500),
  mode: z.enum(['hybrid', 'fulltext', 'semantic']).default('hybrid'),
  documentId: entityIdSchema.optional(),
  folderId: entityIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const askAiSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(2000),
  conversationId: entityIdSchema.optional(),
  documentId: entityIdSchema.optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type CreateBookmarkInput = z.infer<typeof createBookmarkSchema>;
export type CreateAnnotationInput = z.infer<typeof createAnnotationSchema>;
export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
export type AskAiInput = z.infer<typeof askAiSchema>;
