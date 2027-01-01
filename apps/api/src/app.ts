import { createLogger } from '@opportunity-agent/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { getApiEnv } from './config/env.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { applicationsRouter } from './routes/applications.js';
import { healthRouter } from './routes/health.js';
import { opportunitiesRouter } from './routes/opportunities.js';
import { profileRouter } from './routes/profile.js';

export function createApp(): Express {
  const env = getApiEnv();
  const logger = createLogger('api', env.LOG_LEVEL);
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/health', healthRouter);
  app.use('/api/v1/opportunities', opportunitiesRouter);
  app.use('/api/v1/applications', applicationsRouter);
  app.use('/api/v1/profile', profileRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
