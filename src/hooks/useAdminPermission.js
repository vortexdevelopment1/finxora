import { useAuth } from '../contexts/AuthContext';
import { hasAdminPermission } from '../services/admin/staffRoleService';

export function useAdminPermission(moduleName, action = 'View') {
  const { session } = useAuth();
  return hasAdminPermission(session, moduleName, action);
}
