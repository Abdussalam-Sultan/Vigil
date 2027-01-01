import { GeminiAiProvider } from '@opportunity-agent/ai';
import { isSupabaseConfigured } from '@opportunity-agent/database';
import type { ApiResponse } from '@opportunity-agent/shared';
import { Router } from 'express';
import { getApiEnv } from '../config/env.js';

export const healthRouter = Router();

interface HealthStatus {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
  integrations: {
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
  };
}

healthRouter.get('/', (_req, res) => {
  const env = getApiEnv();
  const gemini = new GeminiAiProvider({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL,
  });

  const payload: ApiResponse<HealthStatus> = {
    success: true,
    data: {
      status: 'ok',
      service: 'opportunity-agent-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      integrations: {
        supabaseConfigured: isSupabaseConfigured({
          url: env.SUPABASE_URL,
          anonKey: env.SUPABASE_ANON_KEY,
          serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
        }),
        geminiConfigured: gemini.isConfigured(),
      },
    },
  };

  res.status(200).json(payload);
});
