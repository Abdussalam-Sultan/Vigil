import { Bot, CircleAlert, ShieldCheck } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';

export function LocalAgentPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Local Playwright Agent</CardTitle>
              <CardDescription>
                Opens application portals in your desktop browser, navigates to forms, and fills
                answers already present in an approved draft.
              </CardDescription>
            </div>
            <Badge variant="accent">Playwright enabled</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex gap-3 rounded-xl border border-line bg-surface-subtle p-4">
            <Bot className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-ink">Run the agent on this computer</p>
              <p className="text-ink-muted">
                The agent is a local command-line runner. Give it an approved application draft and
                the opportunity URL; it follows application links, fills matching fields, and leaves
                the browser open for review. It can also use profile details and explicitly mapped
                local document paths supplied in the task.
              </p>
              <code className="mt-2 block overflow-x-auto rounded-lg bg-surface px-3 py-2 text-xs text-ink">
                npm run run --workspace=@opportunity-agent/local-agent -- prepare task.json
              </code>
              <p className="mt-2 text-xs text-ink-muted">
                The task JSON contains the application, approved draft answers, and target URL. See
                the Local Agent section in docs/DEVELOPMENT.md for its fields.
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <div className="mb-2 flex items-center gap-2 font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-success" />
                Safe by default
              </div>
              <p className="text-sm text-ink-muted">
                Preparation never submits. Final submission requires a separate, matching user
                authorisation for that exact application and draft. It will not accept terms or
                invent answers on your behalf.
              </p>
            </div>
            <div className="rounded-xl border border-line p-4">
              <div className="mb-2 flex items-center gap-2 font-medium text-ink">
                <CircleAlert className="h-4 w-4 text-warning" />
                Clear stop reasons
              </div>
              <p className="text-sm text-ink-muted">
                It reports missing required answers or uploads, CAPTCHA checks, repeated pages, and
                portal limits instead of looping or fabricating information.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
