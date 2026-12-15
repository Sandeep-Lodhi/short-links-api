import { Router } from 'express';
import multer from 'multer';
import { createLink, deleteLink, getLink, importLinks, listLinks, updateLink } from '../controllers/linkController.js';
import { authenticate } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/rateLimiters.js';
import validate from '../middleware/validate.js';
import { createLinkSchema, idParamSchema, listLinksSchema, updateLinkSchema } from '../validations/linkSchemas.js';

// The file stays in memory and is never written to disk. 1 MB is far more than 500 rows need.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1 } });

const router = Router();
router.use(authenticate);

router.post('/', writeLimiter, validate(createLinkSchema), createLink);
router.post('/import', writeLimiter, upload.single('file'), importLinks);
router.get('/', validate(listLinksSchema, 'query'), listLinks);
router.get('/:id', validate(idParamSchema, 'params'), getLink);
router.patch('/:id', validate(idParamSchema, 'params'), validate(updateLinkSchema), updateLink);
router.delete('/:id', validate(idParamSchema, 'params'), deleteLink);

export default router;
