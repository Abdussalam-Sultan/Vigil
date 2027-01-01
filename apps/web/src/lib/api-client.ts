import type { ApiResponse } from '@opportunity-agent/shared';
import { webEnv } from '@/config/env';

export interface ApiHealthPayload {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
  integrations: {
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
  };
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${webEnv.apiBaseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  const body = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !body.success || body.data === undefined) {
    throw new Error(body.error?.message ?? `Request failed with status ${String(response.status)}`);
  }

  return body.data;
}

export function fetchApiHealth(): Promise<ApiHealthPayload> {
  return apiFetch<ApiHealthPayload>('/health');
}
