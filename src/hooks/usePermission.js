import { hasPermission } from '../constants/permissions';
import { useAuth } from '../contexts/AuthContext';

export function usePermission(permission) {
  const { session, tenant } = useAuth();
  return hasPermission(session, permission, tenant?.settings);
}
