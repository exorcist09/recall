import crypto from 'node:crypto';
import type {
  AnnotationDto,
  DocumentDetailDto,
  DocumentDto,
  DocumentPageDto,
} from '@recall/types';
import { isPdfBuffer, sanitizeFilename } from '@recall/shared';
import type { CreateAnnotationInput, UpdateDocumentInput } from '@recall/validators';
import { prisma } from '../../database/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { enqueueOcrJob } from '../../queues/ocr.queue.js';
import { storageService } from '../../storage/supabaseStorage.js';

function mapDocument(doc: {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  status: DocumentDto['status'];
  errorMessage: string | null;
  folderId: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
  folder?: {
    id: string;
    name: string;
    parentId: string | null;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  tags?: Array<{ tag: { id: string; name: string; color: string } }>;
  bookmarks?: Array<{ id: string }>;
}): DocumentDto {
  return {
    id: doc.id,
    title: doc.title,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    pageCount: doc.pageCount,
    status: doc.status,
    errorMessage: doc.errorMessage,
    folderId: doc.folderId,
    folder: doc.folder
      ? {
          id: doc.folder.id,
          name: doc.folder.name,
          parentId: doc.folder.parentId,
          createdAt: doc.folder.createdAt.toISOString(),
          updatedAt: doc.folder.updatedAt.toISOString(),
        }
      : null,
    tags: doc.tags?.map((dt) => dt.tag) ?? [],
    isBookmarked: (doc.bookmarks?.length ?? 0) > 0,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    processedAt: doc.processedAt ? doc.processedAt.toISOString() : null,
  };
}

export async function listDocuments(
  userId: string,
  filters: { folderId?: string; status?: string; q?: string; tag?: string },
): Promise<DocumentDto[]> {
  const docs = await prisma.document.findMany({
    where: {
      userId,
      ...(filters.folderId ? { folderId: filters.folderId } : {}),
      ...(filters.status ? { status: filters.status as DocumentDto['status'] } : {}),
      ...(filters.q ? { title: { contains: filters.q, mode: 'insensitive' } } : {}),
      ...(filters.tag
        ? { tags: { some: { tag: { name: { equals: filters.tag, mode: 'insensitive' } } } } }
        : {}),
    },
    include: {
      folder: true,
      tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      bookmarks: { where: { userId }, select: { id: true }, take: 1 },
    },
    orderBy: { createdAt: 'desc' },
  });

  return docs.map(mapDocument);
}

export async function uploadDocument(params: {
  userId: string;
  file: Express.Multer.File;
  title?: string;
  folderId?: string | null;
  process?: boolean;
}): Promise<DocumentDto> {
  const { userId, file, title, folderId, process = true } = params;

  if (!file || file.size === 0 || !file.buffer?.length) {
    throw new AppError(400, 'EMPTY_FILE', 'Uploaded file is empty');
  }
  if (file.mimetype !== 'application/pdf') {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only PDF files are supported');
  }
  if (!isPdfBuffer(file.buffer)) {
    throw new AppError(422, 'INVALID_PDF', 'Uploaded file does not have a valid PDF signature');
  }

  if (folderId) {
    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId },
      select: { id: true },
    });
    if (!folder) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Target folder not found');
    }
  }

  const documentId = `doc_${crypto.randomBytes(10).toString('hex')}`;
  const cleanName = sanitizeFilename(file.originalname);
  const resolvedTitle = (title?.trim() || cleanName.replace(/\.pdf$/i, '')).slice(0, 200);
  const storageKey = storageService.originalPdfKey(userId, documentId);

  const created = await prisma.document.create({
    data: {
      id: documentId,
      userId,
      folderId: folderId ?? null,
      title: resolvedTitle || 'Untitled Document',
      originalName: cleanName,
      mimeType: 'application/pdf',
      fileSize: file.size,
      storageKey,
      status: 'PENDING',
    },
    include: {
      folder: true,
      tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      bookmarks: { where: { userId }, select: { id: true }, take: 1 },
    },
  });

  try {
    await storageService.uploadBuffer(storageKey, file.buffer, 'application/pdf');
    if (process) {
      await enqueueOcrJob({ documentId, userId, storageKey });
    }
  } catch (err) {
    // Roll back both storage object and database row on incomplete upload/queue failure
    await storageService.deleteObject(storageKey).catch(() => undefined);
    await prisma.document.delete({ where: { id: documentId } }).catch(() => undefined);
    throw err;
  }

  return mapDocument(created);
}

export async function getDocumentDetail(
  userId: string,
  documentId: string,
): Promise<DocumentDetailDto> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    include: {
      folder: true,
      tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      bookmarks: { where: { userId }, select: { id: true }, take: 1 },
      pages: { orderBy: { pageNumber: 'asc' } },
    },
  });

  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  const signedUrl = await storageService.createSignedUrl(doc.storageKey, 900).catch(() => null);

  const pages: DocumentPageDto[] = await Promise.all(
    doc.pages.map(async (page) => ({
      id: page.id,
      documentId: page.documentId,
      pageNumber: page.pageNumber,
      width: page.width,
      height: page.height,
      ocrText: page.ocrText,
      ocrConfidence: page.ocrConfidence,
      previewUrl: page.previewKey
        ? await storageService.createSignedUrl(page.previewKey, 900).catch(() => null)
        : null,
    })),
  );

  return {
    ...mapDocument(doc),
    signedUrl,
    pages,
  };
}

export async function updateDocument(
  userId: string,
  documentId: string,
  input: UpdateDocumentInput,
): Promise<DocumentDto> {
  const existing = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  if (input.folderId) {
    const folder = await prisma.folder.findFirst({
      where: { id: input.folderId, userId },
      select: { id: true },
    });
    if (!folder) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Target folder not found');
    }
  }

  await prisma.$transaction(async (tx) => {
    if (input.title !== undefined || input.folderId !== undefined) {
      await tx.document.update({
        where: { id: documentId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
        },
      });
    }

    if (input.tagNames !== undefined) {
      await tx.documentTag.deleteMany({ where: { documentId } });
      const uniqueNames = [...new Set(input.tagNames.map((n) => n.trim()).filter(Boolean))];
      for (const name of uniqueNames) {
        const tag = await tx.tag.upsert({
          where: { userId_name: { userId, name } },
          create: { userId, name },
          update: {},
          select: { id: true },
        });
        await tx.documentTag.create({
          data: { documentId, tagId: tag.id },
        });
      }
    }
  });

  const updated = await prisma.document.findUniqueOrThrow({
    where: { id: documentId },
    include: {
      folder: true,
      tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      bookmarks: { where: { userId }, select: { id: true }, take: 1 },
    },
  });

  return mapDocument(updated);
}

export async function reprocessDocument(userId: string, documentId: string): Promise<DocumentDto> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true, storageKey: true, status: true },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }
  if (doc.status === 'PROCESSING') {
    throw new AppError(409, 'ALREADY_PROCESSING', 'Document is currently processing');
  }

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: { status: 'PENDING', errorMessage: null },
    include: {
      folder: true,
      tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      bookmarks: { where: { userId }, select: { id: true }, take: 1 },
    },
  });

  await enqueueOcrJob({ documentId, userId, storageKey: doc.storageKey });
  return mapDocument(updated);
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  await storageService.deleteDocumentFolder(userId, documentId);
  await prisma.document.delete({ where: { id: documentId } });
}

export async function listAnnotations(
  userId: string,
  documentId: string,
  pageNumber?: number,
): Promise<AnnotationDto[]> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  const rows = await prisma.annotation.findMany({
    where: {
      userId,
      documentId,
      ...(pageNumber ? { pageNumber } : {}),
    },
    orderBy: [{ pageNumber: 'asc' }, { createdAt: 'desc' }],
  });

  return rows.map((a) => ({
    id: a.id,
    documentId: a.documentId,
    pageNumber: a.pageNumber,
    content: a.content,
    highlightText: a.highlightText,
    color: a.color,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }));
}

export async function createAnnotation(
  userId: string,
  input: CreateAnnotationInput,
): Promise<AnnotationDto> {
  const doc = await prisma.document.findFirst({
    where: { id: input.documentId, userId },
    select: { id: true },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  const created = await prisma.annotation.create({
    data: {
      userId,
      documentId: input.documentId,
      pageNumber: input.pageNumber,
      content: input.content,
      highlightText: input.highlightText ?? null,
      color: input.color ?? '#fef08a',
    },
  });

  return {
    id: created.id,
    documentId: created.documentId,
    pageNumber: created.pageNumber,
    content: created.content,
    highlightText: created.highlightText,
    color: created.color,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function deleteAnnotation(userId: string, annotationId: string): Promise<void> {
  const deleted = await prisma.annotation.deleteMany({
    where: { id: annotationId, userId },
  });
  if (deleted.count === 0) {
    throw new AppError(404, 'ANNOTATION_NOT_FOUND', 'Annotation not found');
  }
}
