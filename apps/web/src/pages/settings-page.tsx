import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  LoadingState,
} from '@/components/ui';
import { isWebSupabaseConfigured, webEnv } from '@/config/env';
import { fetchApiHealth } from '@/lib/api-client';

export function SettingsPage() {
  const healthQuery = useQuery({
    queryKey: ['api-health-settings'],
    queryFn: fetchApiHealth,
    retry: false,
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Frontend Environment</CardTitle>
              <CardDescription>
                Client-side runtime variables detected by the Vite application.
              </CardDescription>
            </div>
            <Badge variant={isWebSupabaseConfigured() ? 'primary' : 'accent'}>
              {isWebSupabaseConfigured() ? 'Supabase env set' : 'Supabase env unconfigured'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3.5 py-2.5">
            <span className="text-ink-muted">API Base URL</span>
            <code className="text-xs font-medium text-ink">{webEnv.apiBaseUrl}</code>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3.5 py-2.5">
            <span className="text-ink-muted">Supabase Client Config</span>
            <span className="text-xs font-medium text-ink">
              {isWebSupabaseConfigured() ? 'Configured' : 'Missing VITE_SUPABASE_URL / ANON_KEY'}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Backend API Connectivity</CardTitle>
              <CardDescription>
                Queries <code>GET /health</code> on the Node.js API server.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void healthQuery.refetch();
              }}
            >
              Recheck
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {healthQuery.isPending ? (
            <LoadingState title="Contacting API health endpoint…" />
          ) : healthQuery.isError ? (
            <ErrorState
              title="API server not reachable"
              description={
                healthQuery.error instanceof Error
                  ? healthQuery.error.message
                  : 'Ensure apps/api is running on the configured API base URL.'
              }
              onRetry={() => {
                void healthQuery.refetch();
              }}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <p className="text-xs text-ink-muted">Service</p>
                <p className="mt-1 text-sm font-semibold text-ink">{healthQuery.data.service}</p>
              </div>
              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <p className="text-xs text-ink-muted">Supabase (Server)</p>
                <div className="mt-1.5">
                  <Badge variant={healthQuery.data.integrations.supabaseConfigured ? 'primary' : 'accent'}>
                    {healthQuery.data.integrations.supabaseConfigured ? 'Configured' : 'Unconfigured'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-lg border border-line bg-canvas p-3.5">
                <p className="text-xs text-ink-muted">Google Gemini (Server)</p>
                <div className="mt-1.5">
                  <Badge variant={healthQuery.data.integrations.geminiConfigured ? 'primary' : 'accent'}>
                    {healthQuery.data.integrations.geminiConfigured ? 'Configured' : 'Unconfigured'}
                  </Badge>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
