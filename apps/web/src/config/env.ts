export const webEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'Opportunity Agent',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
} as const;

export function isWebSupabaseConfigured(): boolean {
  return Boolean(webEnv.supabaseUrl && webEnv.supabaseAnonKey);
}
