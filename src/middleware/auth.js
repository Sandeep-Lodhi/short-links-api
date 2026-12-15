import AppError from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/tokens.js';

// Reads "Authorization: Bearer <token>" and puts { id, role } on req.user.
export const authenticate = (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError(401, 'Access token is missing');
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
  } catch {
    throw new AppError(401, 'Access token is invalid or expired');
  }
  next();
};

// Use after authenticate. Allows the request only for the given roles.
export const authorize = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw new AppError(403, 'You do not have permission to do this');
  next();
};
