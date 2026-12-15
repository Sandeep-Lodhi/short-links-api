import { Router } from 'express';
import { changeRole, deleteAnyLink, listUsers } from '../controllers/adminController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { idParamSchema, listUsersSchema, roleSchema } from '../validations/linkSchemas.js';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/users', validate(listUsersSchema, 'query'), listUsers);
router.patch('/users/:id/role', validate(idParamSchema, 'params'), validate(roleSchema), changeRole);
router.delete('/links/:id', validate(idParamSchema, 'params'), deleteAnyLink);

export default router;
