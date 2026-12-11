import { Router } from 'express';
import { createBookmarkSchema } from '@recall/validators';
import { prisma } from '../../database/prisma.js';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';

export const bookmarksRouter: Router = Router();
bookmarksRouter.use(requireAuth);

bookmarksRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const bookmarks = await prisma.bookmark.findMany({
    where: { userId },
    include: { document: { select: { title: true } } },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    bookmarks: bookmarks.map((b) => ({
      id: b.id,
      documentId: b.documentId,
      pageNumber: b.pageNumber,
      label: b.label,
      documentTitle: b.document.title,
      createdAt: b.createdAt.toISOString(),
    })),
  });
});

bookmarksRouter.post('/', validateBody(createBookmarkSchema), async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const { documentId, pageNumber, label } = req.body;

  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    select: { id: true, title: true },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }

  const bookmark = await prisma.bookmark.create({
    data: {
      userId,
      documentId,
      pageNumber: pageNumber ?? null,
      label: label ?? null,
    },
  });

  res.status(201).json({
    bookmark: {
      id: bookmark.id,
      documentId: bookmark.documentId,
      pageNumber: bookmark.pageNumber,
      label: bookmark.label,
      documentTitle: doc.title,
      createdAt: bookmark.createdAt.toISOString(),
    },
  });
});

bookmarksRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const id = String(req.params.id);

  const deleted = await prisma.bookmark.deleteMany({ where: { id, userId } });
  if (deleted.count === 0) {
    throw new AppError(404, 'BOOKMARK_NOT_FOUND', 'Bookmark not found');
  }
  res.json({ ok: true });
});
