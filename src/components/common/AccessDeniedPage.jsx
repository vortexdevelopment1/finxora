import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../contexts/AuthContext';
import Button from '../ui/Button';

export default function AccessDeniedPage() {
  const { session } = useAuth();
  const homePath =
    session?.portal === 'admin' ? ROUTES.ADMIN.DASHBOARD : ROUTES.FILER.DASHBOARD;

  return (
    <div className="flex min-h-[65vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-8 text-center shadow-[var(--shadow-xs)]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger/12 text-danger">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="heading-section">Access Denied</h1>
        <p className="mt-2 text-sm text-muted">
          Your current role ({session?.role || 'Guest'}) does not have permission to view this
          page.
        </p>
        <div className="mt-5 flex justify-center">
          <Link to={homePath}>
            <Button variant="primary" size="sm">
              Return to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
