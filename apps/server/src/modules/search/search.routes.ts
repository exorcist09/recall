import { Router } from 'express';
import { searchQuerySchema, type SearchQueryInput } from '@recall/validators';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { validateQuery } from '../../middleware/validate.js';
import { searchDocuments } from './search.service.js';

export const searchRouter: Router = Router();
searchRouter.use(requireAuth);

searchRouter.get('/', validateQuery(searchQuerySchema), async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const query = res.locals.query as SearchQueryInput;

  const results = await searchDocuments({
    userId,
    q: query.q,
    mode: query.mode,
    documentId: query.documentId,
    folderId: query.folderId,
    limit: query.limit,
  });

  res.json({ results, query: query.q, mode: query.mode });
});
