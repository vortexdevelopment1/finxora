import { Navigate } from 'react-router-dom';
import { hasPermission } from '../../constants/permissions';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../contexts/AuthContext';
import { hasAdminPermission } from '../../services/admin/staffRoleService';
import AccessDeniedPage from './AccessDeniedPage';

/**
 * Protects portal routes against unauthenticated access, cross-portal access, and missing permissions.
 */
export default function RouteGuard({
  portal = 'filer',
  permission = null,
  adminModule = null,
  adminAction = 'View',
  children,
}) {
  const { session, tenant, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    const loginPath = portal === 'admin' ? ROUTES.ADMIN.LOGIN : ROUTES.FILER.LOGIN;
    return <Navigate to={loginPath} replace />;
  }

  if (session.portal !== portal) {
    return <AccessDeniedPage />;
  }

  if (portal === 'filer' && permission && !hasPermission(session, permission, tenant?.settings)) {
    return <AccessDeniedPage />;
  }

  if (portal === 'admin' && adminModule && !hasAdminPermission(session, adminModule, adminAction)) {
    return <AccessDeniedPage />;
  }

  return children;
}
