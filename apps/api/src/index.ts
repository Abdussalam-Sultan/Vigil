import { createLogger } from '@opportunity-agent/shared';
import { createApp } from './app.js';
import { getApiEnv } from './config/env.js';

const env = getApiEnv();
const logger = createLogger('api', env.LOG_LEVEL);
const app = createApp();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  logger.info('Opportunity Agent API listening', {
    host: env.API_HOST,
    port: env.API_PORT,
    environment: env.NODE_ENV,
  });
});

const shutdown = (signal: string): void => {
  logger.info('Shutting down API server', { signal });
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => {
  shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
