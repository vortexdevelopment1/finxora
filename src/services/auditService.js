import * as db from './db';

const MOCK_IP = '103.24.98.42';

/**
 * Append-only audit trail logger.
 * Intentionally exposes NO update or delete methods anywhere.
 */
export function log(action, details = '', actorOverride = null, extra = {}) {
  const session = actorOverride || db.get('session', null);
  const logs = db.get('audit_logs', []);

  const actorType =
    session?.portal === 'admin' ? 'admin' : session?.portal === 'filer' ? 'filer' : 'system';

  const entry = {
    id: db.generateId('aud'),
    action,
    details,
    entity: extra?.entity || '',
    beforeAfter: extra?.beforeAfter || '',
    actorType,
    tenantId: session?.tenantId ?? null,
    userId: session?.userId ?? null,
    userName: session?.name ?? 'System',
    userEmail: session?.email ?? '—',
    userRole: session?.role ?? 'Guest',
    ip: MOCK_IP,
    timestamp: new Date().toISOString(),
  };

  db.set('audit_logs', [entry, ...logs]);
  return entry;
}

/**
 * Returns audit logs scoped strictly to the active Filer session's tenantId.
 * Never returns another tenant's entries or platform-level (tenantId === null) entries.
 */
export function getAuditLogs() {
  const session = db.get('session', null);
  if (!session?.tenantId || session?.portal === 'admin') return [];

  const logs = db.get('audit_logs', []);
  return logs.filter((entry) => entry.tenantId === session.tenantId);
}

/**
 * Platform-wide audit trail for Super Admin / authorized Admin staff only.
 */
export function getPlatformAuditLogs({
  actorType = '',
  tenantId = '',
  action = '',
  dateFrom = '',
  dateTo = '',
  search = '',
} = {}) {
  const session = db.get('session', null);
  if (!session || session.portal !== 'admin') {
    throw new Error('Access denied: Admin session required for platform audit logs.');
  }

  const roleIds = session.adminRoles || [];
  const isSuper = roleIds.includes('role_super_admin') || session.role === 'Super Admin';
  if (!isSuper) {
    const roles = db.get('admin_roles', []).filter((r) => r.active && roleIds.includes(r.id));
    const allowed = roles.some((r) => Boolean(r.permissions?.['Audit Log']?.View));
    if (!allowed) {
      throw new Error('Access denied: missing Audit Log (View) permission.');
    }
  }

  const q = search.trim().toLowerCase();
  const logs = db.get('audit_logs', []);

  return logs.filter((entry) => {
    if (actorType && (entry.actorType || (entry.tenantId ? 'filer' : 'admin')) !== actorType) {
      return false;
    }
    if (tenantId) {
      if (tenantId === '__platform__') {
        if (entry.tenantId !== null) return false;
      } else if (entry.tenantId !== tenantId) {
        return false;
      }
    }
    if (action && entry.action !== action) return false;
    if (dateFrom && entry.timestamp.slice(0, 10) < dateFrom) return false;
    if (dateTo && entry.timestamp.slice(0, 10) > dateTo) return false;
    if (q) {
      const hay = `${entry.action} ${entry.details} ${entry.entity || ''} ${entry.userName} ${entry.userEmail} ${entry.beforeAfter || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
