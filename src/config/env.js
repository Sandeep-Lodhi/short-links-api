import 'dotenv/config';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
};

const number = (name, fallback) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value)) throw new Error(`Environment variable ${name} must be a number`);
  return value;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: number('PORT', 5000),
  mongoUri: required('MONGO_URI'),
  jwtSecret: required('JWT_SECRET'),
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenDays: number('REFRESH_TOKEN_DAYS', 7),
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean),
  baseUrl: (process.env.BASE_URL || '').replace(/\/+$/, ''),
  // Number of reverse proxies in front of the app (0 = none). Needed so rate limits see the real client IP.
  trustProxy: number('TRUST_PROXY', 0),
  // Limits can be raised in tests so that they do not block normal test traffic.
  authRateLimit: number('AUTH_RATE_LIMIT', 10),
  writeRateLimit: number('WRITE_RATE_LIMIT', 30),
};

if (env.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long');

export default env;
