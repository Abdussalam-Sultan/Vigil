import { createLogger, NotImplementedError } from '@opportunity-agent/shared';

const logger = createLogger('worker-preparation');

export async function runPreparationWorker(): Promise<never> {
  logger.info('Preparation worker invoked', {
    status: 'scaffold_only',
  });
  return Promise.reject(new NotImplementedError('workers/preparation'));
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  runPreparationWorker().catch((error: unknown) => {
    logger.warn('Preparation worker exited cleanly as unimplemented scaffold', {
      reason: error instanceof Error ? error.message : String(error),
    });
  });
}
