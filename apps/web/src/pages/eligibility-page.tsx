import { CheckCircle2 } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from '@/components/ui';

export function EligibilityPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Eligibility Assessments</CardTitle>
              <CardDescription>
                Structured criteria checks comparing applicant profile attributes against programme
                requirements.
              </CardDescription>
            </div>
            <Badge variant="neutral">workers/eligibility · Scaffolded</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="No eligibility assessments available"
            description="Once opportunities are discovered and your applicant profile is persisted, the eligibility engine will evaluate nationality, academic level, GPA, field of study, and deadline constraints."
          />
        </CardContent>
      </Card>
    </div>
  );
}
