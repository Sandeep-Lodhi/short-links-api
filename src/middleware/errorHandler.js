import multer from 'multer';
import AppError from '../utils/AppError.js';

export const notFound = (_req, _res, next) => next(new AppError(404, 'Route not found'));

// Every error ends here. Known errors get their own status; anything else is a 500 with no details.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ message: err.message, ...(err.details && { errors: err.details }) });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (maximum 1 MB)' : 'File upload failed';
    return res.status(400).json({ message });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Request body is not valid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request body is too large' });
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id' });
  if (err.code === 11000) return res.status(409).json({ message: 'This value is already in use' });

  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
};
