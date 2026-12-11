import { Router } from 'express';
import multer from 'multer';
import { MAX_PDF_SIZE_BYTES } from '@recall/shared';
import { createAnnotationSchema, updateDocumentSchema } from '@recall/validators';
import { getAuthUserId, requireAuth, type AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { AppError } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import {
  createAnnotation,
  deleteAnnotation,
  deleteDocument,
  getDocumentDetail,
  listAnnotations,
  listDocuments,
  reprocessDocument,
  updateDocument,
  uploadDocument,
} from './documents.service.js';

export const documentsRouter: Router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
});

documentsRouter.use(requireAuth);

documentsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  const docs = await listDocuments(userId, {
    folderId: typeof req.query.folderId === 'string' ? req.query.folderId : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
  });
  res.json({ documents: docs });
});

documentsRouter.post('/upload', upload.single('file'), async (req: AuthenticatedRequest, res) => {
  const userId = getAuthUserId(req);
  if (!req.file) {
    throw new AppError(400, 'FILE_REQUIRED', 'PDF file field "file" is required');
  }

  const title = typeof req.body.title === 'string' ? req.body.title : undefined;
  const folderId =
    typeof req.body.folderId === 'string' && req.body.folderId.length > 0
      ? req.body.folderId
      : null;
  const shouldProcess = req.body.process !== 'false';

  const doc = await uploadDocument({
    userId,
    file: req.file,
    title,
    folderId,
    process: shouldProcess,
  });
  res.status(201).json({ document: doc });
});

documentsRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  const doc = await getDocumentDetail(getAuthUserId(req), String(req.params.id));
  res.json({ document: doc });
});

documentsRouter.patch('/:id', validateBody(updateDocumentSchema), async (req: AuthenticatedRequest, res) => {
  const doc = await updateDocument(getAuthUserId(req), String(req.params.id), req.body);
  res.json({ document: doc });
});

documentsRouter.post('/:id/reprocess', async (req: AuthenticatedRequest, res) => {
  const doc = await reprocessDocument(getAuthUserId(req), String(req.params.id));
  res.json({ document: doc });
});

documentsRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  await deleteDocument(getAuthUserId(req), String(req.params.id));
  res.json({ ok: true });
});

documentsRouter.get('/:id/annotations', async (req: AuthenticatedRequest, res) => {
  const rawPage = req.query.pageNumber;
  const pageNumber = typeof rawPage === 'string' && Number(rawPage) > 0 ? Number(rawPage) : undefined;
  const annotations = await listAnnotations(getAuthUserId(req), String(req.params.id), pageNumber);
  res.json({ annotations });
});

documentsRouter.post('/:id/annotations', async (req: AuthenticatedRequest, res) => {
  const parsed = createAnnotationSchema.safeParse({
    ...req.body,
    documentId: String(req.params.id),
  });
  if (!parsed.success) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Invalid annotation payload', {
      fields: parsed.error.flatten().fieldErrors,
    });
  }
  const annotation = await createAnnotation(getAuthUserId(req), parsed.data);
  res.status(201).json({ annotation });
});

documentsRouter.delete('/:id/annotations/:annotationId', async (req: AuthenticatedRequest, res) => {
  await deleteAnnotation(getAuthUserId(req), String(req.params.annotationId));
  res.json({ ok: true });
});
