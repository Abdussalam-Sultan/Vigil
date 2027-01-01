import { APP_ROUTES } from '@opportunity-agent/shared';
import { Link } from 'react-router-dom';
import { Button, EmptyState } from '@/components/ui';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      description="The route you requested does not exist in Opportunity Agent."
      action={
        <Link to={APP_ROUTES.dashboard}>
          <Button size="sm">Return to Overview</Button>
        </Link>
      }
    />
  );
}
