import { Router } from 'express';
import { login, logout, me, refresh, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import validate from '../middleware/validate.js';
import { loginSchema, refreshSchema, registerSchema } from '../validations/authSchemas.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), register);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/refresh', authLimiter, validate(refreshSchema), refresh);
router.post('/logout', validate(refreshSchema), logout);
router.get('/me', authenticate, me);

export default router;
