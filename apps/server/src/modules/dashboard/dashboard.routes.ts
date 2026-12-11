import { Router } from 'express';
import { prisma } from '../../database/prisma.js';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export const dashboardRouter: Router = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);

  const [statusCounts, pageSum, totalFolders, totalBookmarks, recent] = await Promise.all([
    prisma.document.groupBy({
      by: ['status'],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.document.aggregate({
      where: { userId },
      _sum: { pageCount: true },
    }),
    prisma.folder.count({ where: { userId } }),
    prisma.bookmark.count({ where: { userId } }),
    prisma.document.findMany({
      where: { userId },
      include: {
        folder: true,
        tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
        bookmarks: { where: { userId }, select: { id: true }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
  ]);

  const countsByStatus = new Map(statusCounts.map((s) => [s.status, s._count._all]));
  const completedDocuments = countsByStatus.get('COMPLETED') ?? 0;
  const processingDocuments =
    (countsByStatus.get('PENDING') ?? 0) + (countsByStatus.get('PROCESSING') ?? 0);
  const failedDocuments = countsByStatus.get('FAILED') ?? 0;
  const totalDocuments = completedDocuments + processingDocuments + failedDocuments;

  res.json({
    stats: {
      totalDocuments,
      completedDocuments,
      processingDocuments,
      failedDocuments,
      totalPages: pageSum._sum.pageCount ?? 0,
      totalFolders,
      totalBookmarks,
      recentDocuments: recent.map((doc) => ({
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
        tags: doc.tags.map((dt) => dt.tag),
        isBookmarked: doc.bookmarks.length > 0,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        processedAt: doc.processedAt ? doc.processedAt.toISOString() : null,
      })),
    },
  });
});
