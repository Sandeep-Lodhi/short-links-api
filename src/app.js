import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import env from './config/env.js';
import { redirect } from './controllers/linkController.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import linkRoutes from './routes/linkRoutes.js';

// The app is built without listening, so tests can use it directly.
export const createApp = () => {
  const app = express();

  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json({ limit: '20kb' }));

  app.get('/health', (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', database: dbUp ? 'up' : 'down' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/links', linkRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', notFound);

  // Last, so that it does not catch the routes above.
  app.get('/:code', redirect);

  app.use(notFound);
  app.use(errorHandler);
  return app;
};
