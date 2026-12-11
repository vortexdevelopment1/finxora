import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import Button from '../ui/Button';

export default function NotFoundPage({ portal = 'Finxora' }) {
  const isAdmin = portal.toLowerCase().includes('admin');
  const target = isAdmin ? ROUTES.ADMIN.DASHBOARD : ROUTES.FILER.DASHBOARD;

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-8 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <FileQuestion className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-wider text-muted">
          404 • {portal}
        </p>
        <h1 className="mt-1 text-xl font-bold text-text">Page not found</h1>
        <p className="mt-1.5 text-xs text-muted">
          The page you requested does not exist or has been moved.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link to={target}>
            <Button size="sm">Go to dashboard</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
