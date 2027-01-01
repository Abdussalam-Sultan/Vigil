import { ExternalServiceUnconfiguredError } from '@opportunity-agent/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './schema.js';

export type TypedSupabaseClient = SupabaseClient<Database>;

export interface SupabaseConfig {
  url?: string;
  anonKey?: string;
  serviceRoleKey?: string;
}

export function isSupabaseConfigured(config: SupabaseConfig): boolean {
  return Boolean(config.url && (config.serviceRoleKey || config.anonKey));
}

/**
 * Creates a Supabase service-role client for trusted server/worker contexts.
 * Throws ExternalServiceUnconfiguredError when environment variables are absent.
 */
export function createSupabaseServiceClient(config: SupabaseConfig): TypedSupabaseClient {
  if (!config.url || !config.serviceRoleKey) {
    throw new ExternalServiceUnconfiguredError('Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
  }

  return createClient<Database>(config.url, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Creates a Supabase anon client for user-scoped requests.
 */
export function createSupabaseAnonClient(config: SupabaseConfig): TypedSupabaseClient {
  if (!config.url || !config.anonKey) {
    throw new ExternalServiceUnconfiguredError('Supabase (SUPABASE_URL / SUPABASE_ANON_KEY)');
  }

  return createClient<Database>(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
