import 'dotenv/config';
import { apiEnvSchema, type ApiEnv } from '@opportunity-agent/validation';

let cachedEnv: ApiEnv | null = null;

export function getApiEnv(): ApiEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = apiEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid API environment configuration: ${JSON.stringify(formatted)}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
