import Joi from 'joi';
import { ROLES } from '../models/User.js';
import { RESERVED_CODES } from '../utils/code.js';

const url = Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(2048);
const alias = Joi.string()
  .trim()
  .pattern(/^[A-Za-z0-9_-]{3,30}$/)
  .custom((value, helpers) => (RESERVED_CODES.has(value.toLowerCase()) ? helpers.error('any.invalid') : value))
  .messages({
    'string.pattern.base': 'alias must be 3 to 30 letters, digits, "-" or "_"',
    'any.invalid': 'alias is a reserved word',
  });
const expiresAt = Joi.date().iso().greater('now').allow(null);

export const createLinkSchema = Joi.object({ url: url.required(), alias, expiresAt });
export const updateLinkSchema = Joi.object({ url, expiresAt }).min(1);
export const csvRowSchema = Joi.object({ url: url.required(), alias });

export const idParamSchema = Joi.object({ id: Joi.string().hex().length(24).required() });

const page = Joi.number().integer().min(1).default(1);
const limit = Joi.number().integer().min(1).max(100).default(20);

export const listLinksSchema = Joi.object({
  page,
  limit,
  sort: Joi.string().valid('createdAt', '-createdAt', 'clicks', '-clicks').default('-createdAt'),
  search: Joi.string().trim().max(100),
});

export const listUsersSchema = Joi.object({ page, limit });
export const roleSchema = Joi.object({ role: Joi.string().valid(...ROLES).required() });
