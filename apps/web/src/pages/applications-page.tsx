import { FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';

export function ApplicationsPage() {
  const [policyDialogOpen, setPolicyDialogOpen] = useState(false);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Application Tracker</CardTitle>
              <CardDescription>
                Manage application drafts, explicit user approvals, and submission records.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPolicyDialogOpen(true);
              }}
            >
              Review Approval Policy
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Opportunity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Draft Approval</TableHead>
                  <TableHead>Submission Authorisation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <td colSpan={4} className="p-0">
                    <EmptyState
                      className="rounded-none border-0"
                      icon={<FileCheck2 className="h-5 w-5" />}
                      title="No applications tracked yet"
                      description="Applications enter this tracker after eligibility assessment and draft preparation. Draft approval and final submission authorisation remain strictly user-controlled."
                      action={<Badge variant="accent">Human approval enforced</Badge>}
                    />
                  </td>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={policyDialogOpen}
        onClose={() => {
          setPolicyDialogOpen(false);
        }}
        title="Draft Approval & Submission Authorisation Policy"
        description="Safeguards enforced across the API, database schema, and local Playwright agent."
        footer={
          <Button
            size="sm"
            onClick={() => {
              setPolicyDialogOpen(false);
            }}
          >
            Understood
          </Button>
        }
      >
        <div className="space-y-3 text-sm text-ink-muted">
          <p>
            1. <strong className="text-ink">Draft approval:</strong> Prepared statements and form
            responses stay in <code>awaiting_draft_approval</code> until explicitly approved by the
            user.
          </p>
          <p>
            2. <strong className="text-ink">Final submission authorisation:</strong> Neither cloud
            workers nor the local Playwright agent may submit an application without a recorded
            submission authorisation entry.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
