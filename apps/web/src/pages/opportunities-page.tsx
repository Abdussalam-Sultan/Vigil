import {
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_CATEGORY_LABELS,
  type OpportunityCategory,
} from '@opportunity-agent/shared';
import { Compass } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from '@/components/ui';

export function OpportunitiesPage() {
  const { pushToast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<OpportunityCategory | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Opportunity Feed</CardTitle>
              <CardDescription>
                Discovered scholarships, internships, SIWES placements, fellowships, grants,
                competitions, graduate programmes and jobs will appear here.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                pushToast({
                  title: 'Discovery worker not yet implemented',
                  description:
                    'Configure Supabase, Gemini, and workers/discovery in Milestone 2 to fetch live opportunities.',
                  tone: 'info',
                });
              }}
            >
              Trigger Discovery
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                aria-label="Search opportunities"
                placeholder="Filter by programme title or provider (placeholder)"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                }}
              />
            </div>
            <Select
              aria-label="Filter by opportunity category"
              value={selectedCategory}
              onChange={(event) => {
                setSelectedCategory(event.target.value as OpportunityCategory | 'all');
              }}
            >
              <option value="all">All categories</option>
              {OPPORTUNITY_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {OPPORTUNITY_CATEGORY_LABELS[category]}
                </option>
              ))}
            </Select>
          </div>

          <TableContainerPreview selectedCategory={selectedCategory} searchTerm={searchTerm} />
        </CardContent>
      </Card>
    </div>
  );
}

function TableContainerPreview({
  selectedCategory,
  searchTerm,
}: {
  selectedCategory: OpportunityCategory | 'all';
  searchTerm: string;
}) {
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opportunity</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Deadline</TableHead>
              <TableHead>Workflow</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <td colSpan={4} className="p-0">
                <EmptyState
                  className="border-0 rounded-none"
                  icon={<Compass className="h-5 w-5" />}
                  title="No opportunities ingested yet"
                  description={
                    selectedCategory === 'all' && !searchTerm
                      ? 'The cloud discovery worker (workers/discovery) and Supabase persistence layer are scaffolded and awaiting implementation.'
                      : 'No ingested opportunities match the current filter because discovery has not been connected yet.'
                  }
                  action={<Badge variant="neutral">API endpoint: GET /api/v1/opportunities (501)</Badge>}
                />
              </td>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
