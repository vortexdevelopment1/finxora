import { usePermission } from '../../hooks/usePermission';

/**
 * Conditionally renders children only if the active user has the required permission.
 */
export default function Can({ permission, fallback = null, children }) {
  const allowed = usePermission(permission);
  return allowed ? children : fallback;
}
