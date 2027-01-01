import {
  APP_ROUTES,
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_CATEGORY_LABELS,
} from '@opportunity-agent/shared';
import { ArrowRight, CheckCircle2, Compass, FileCheck2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Daily Opportunity Discovery',
    description:
      'Scheduled cloud workers scan configured sources for scholarships, internships, SIWES placements, fellowships, grants, competitions, graduate programmes and jobs.',
    status: 'Scaffolded',
    to: APP_ROUTES.opportunities,
    icon: Compass,
  },
  {
    step: '02',
    title: 'Eligibility Assessment',
    description:
      'Evaluates discovered opportunities against your verified academic and professional profile before drafting begins.',
    status: 'Scaffolded',
    to: APP_ROUTES.eligibility,
    icon: CheckCircle2,
  },
  {
    step: '03',
    title: 'Draft Preparation & Review',
    description:
      'Prepares structured application answers and statements for your explicit review and approval.',
    status: 'Scaffolded',
    to: APP_ROUTES.applications,
    icon: FileCheck2,
  },
  {
    step: '04',
    title: 'Authorised Submission',
    description:
      'No application is submitted without your final authorisation. Supported portals can be assisted via the local Playwright agent.',
    status: 'Scaffolded',
    to: APP_ROUTES.localAgent,
    icon: ShieldCheck,
  },
];

export function DashboardPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Project Foundation Active</CardTitle>
              <CardDescription>
                Core workspace shell, shared contracts, and architectural boundaries are ready.
                Automated discovery and database persistence are not yet connected.
              </CardDescription>
            </div>
            <Badge variant="accent">Milestone 1 · Foundation</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {OPPORTUNITY_CATEGORIES.map((category) => (
              <Badge key={category} variant="sage">
                {OPPORTUNITY_CATEGORY_LABELS[category]}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link to={APP_ROUTES.profile}>
              <Button size="sm">Review Profile Schema</Button>
            </Link>
            <Link to={APP_ROUTES.settings}>
              <Button variant="outline" size="sm">
                Inspect Environment Status
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {WORKFLOW_STAGES.map((stage) => {
          const Icon = stage.icon;
          return (
            <Card key={stage.step} className="flex flex-col justify-between">
              <CardHeader className="border-b-0 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-soft text-forest">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-semibold text-ink-muted">STAGE {stage.step}</span>
                  </div>
                  <Badge variant="neutral">{stage.status}</Badge>
                </div>
                <CardTitle className="pt-2">{stage.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-0">
                <p className="text-sm leading-relaxed text-ink-muted">{stage.description}</p>
                <div>
                  <Link
                    to={stage.to}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
                  >
                    Open workspace view
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
