import { Router } from 'express';
import { askAiSchema } from '@recall/validators';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { validateBody } from '../../middleware/validate.js';
import {
  askAssistant,
  deleteConversation,
  getConversationDetail,
  listConversations,
} from './ai.service.js';

export const aiRouter: Router = Router();
aiRouter.use(requireAuth);

aiRouter.get('/conversations', async (req: AuthenticatedRequest, res) => {
  const conversations = await listConversations(getAuthUserId(req));
  res.json({ conversations });
});

aiRouter.get('/conversations/:id', async (req: AuthenticatedRequest, res) => {
  const conversation = await getConversationDetail(getAuthUserId(req), String(req.params.id));
  res.json({ conversation });
});

aiRouter.delete('/conversations/:id', async (req: AuthenticatedRequest, res) => {
  await deleteConversation(getAuthUserId(req), String(req.params.id));
  res.json({ ok: true });
});

aiRouter.post('/ask', validateBody(askAiSchema), async (req: AuthenticatedRequest, res) => {
  const result = await askAssistant(getAuthUserId(req), req.body);
  res.status(201).json(result);
});
