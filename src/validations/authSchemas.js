import Joi from 'joi';

export const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  // bcrypt reads only the first 72 bytes, so longer passwords are refused instead of silently cut.
  password: Joi.string().min(8).max(72).required(),
});

export const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().max(72).required(),
});

export const refreshSchema = Joi.object({
  refreshToken: Joi.string().hex().length(96).required(),
});
