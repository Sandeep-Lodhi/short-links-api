import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import env from '../config/env.js';

const limiter = (options) =>
  rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many requests. Please try again later.' },
    ...options,
  });

// Login, register and refresh: per IP address, to slow down password guessing.
export const authLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: env.authRateLimit });

// Creating links: per signed-in user, so one user cannot flood the database.
export const writeLimiter = limiter({
  windowMs: 60 * 1000,
  limit: env.writeRateLimit,
  keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
});
