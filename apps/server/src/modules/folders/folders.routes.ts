import { Router } from 'express';
import { createFolderSchema, updateFolderSchema } from '@recall/validators';
import { prisma } from '../../database/prisma.js';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';

export const foldersRouter: Router = Router();
foldersRouter.use(requireAuth);

foldersRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const folders = await prisma.folder.findMany({
    where: { userId },
    include: { _count: { select: { documents: true } } },
    orderBy: { name: 'asc' },
  });

  res.json({
    folders: folders.map((f) => ({
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      documentCount: f._count.documents,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    })),
  });
});

foldersRouter.post('/', validateBody(createFolderSchema), async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const { name, parentId } = req.body;

  if (parentId) {
    const parent = await prisma.folder.findFirst({
      where: { id: parentId, userId },
      select: { id: true },
    });
    if (!parent) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Parent folder not found');
    }
  }

  const folder = await prisma.folder.create({
    data: { userId, name, parentId: parentId ?? null },
  });

  res.status(201).json({
    folder: {
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      documentCount: 0,
      createdAt: folder.createdAt.toISOString(),
      updatedAt: folder.updatedAt.toISOString(),
    },
  });
});

foldersRouter.patch('/:id', validateBody(updateFolderSchema), async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const id = String(req.params.id);
  const { name, parentId } = req.body;

  const existing = await prisma.folder.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) {
    throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
  }

  if (parentId === id) {
    throw new AppError(400, 'INVALID_PARENT', 'A folder cannot be its own parent');
  }

  if (parentId) {
    const parent = await prisma.folder.findFirst({
      where: { id: parentId, userId },
      select: { id: true },
    });
    if (!parent) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Parent folder not found');
    }
  }

  const folder = await prisma.folder.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(parentId !== undefined ? { parentId } : {}),
    },
    include: { _count: { select: { documents: true } } },
  });

  res.json({
    folder: {
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      documentCount: folder._count.documents,
      createdAt: folder.createdAt.toISOString(),
      updatedAt: folder.updatedAt.toISOString(),
    },
  });
});

foldersRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const id = String(req.params.id);

  const deleted = await prisma.folder.deleteMany({ where: { id, userId } });
  if (deleted.count === 0) {
    throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
  }
  res.json({ ok: true });
});
