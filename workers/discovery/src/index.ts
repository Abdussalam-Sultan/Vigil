import { createLogger, NotImplementedError } from '@opportunity-agent/shared';

const logger = createLogger('worker-discovery');

export async function runDiscoveryWorker(): Promise<never> {
  logger.info('Discovery worker invoked', {
    status: 'scaffold_only',
  });
  return Promise.reject(new NotImplementedError('workers/discovery'));
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  runDiscoveryWorker().catch((error: unknown) => {
    logger.warn('Discovery worker exited cleanly as unimplemented scaffold', {
      reason: error instanceof Error ? error.message : String(error),
    });
  });
}
