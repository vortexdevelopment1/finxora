import { useAdminPermission } from '../../hooks/useAdminPermission';

export default function AdminCan({ module, action = 'View', fallback = null, children }) {
  const allowed = useAdminPermission(module, action);
  return allowed ? children : fallback;
}
