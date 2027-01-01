import { createLogger, NotImplementedError } from '@opportunity-agent/shared';

const logger = createLogger('worker-eligibility');

export async function runEligibilityWorker(): Promise<never> {
  logger.info('Eligibility worker invoked', {
    status: 'scaffold_only',
  });
  return Promise.reject(new NotImplementedError('workers/eligibility'));
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  runEligibilityWorker().catch((error: unknown) => {
    logger.warn('Eligibility worker exited cleanly as unimplemented scaffold', {
      reason: error instanceof Error ? error.message : String(error),
    });
  });
}
