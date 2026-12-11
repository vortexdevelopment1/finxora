import * as auditService from '../auditService';
import { getSession } from '../authService';
import { getSubscriptionState, getTenantUsage } from '../billingService';
import * as db from '../db';
import {
  getApprovalSettings,
  hasAdminPermission,
  requestApproval,
} from './staffRoleService';

function requireAdminPerm(action = 'View') {
  const session = getSession();
  if (!hasAdminPermission(session, 'Filer Accounts', action)) {
    throw new Error('Access denied: missing Filer Accounts permission.');
  }
  return session;
}

export function getAllFilerTenants({ search = '', plan = '', status = '' } = {}) {
  requireAdminPerm('View');
  const tenants = db.get('tenants', []);
  const q = search.trim().toLowerCase();

  return tenants
    .map((t) => {
      const sub = getSubscriptionState(t);
      const usage = getTenantUsage(t.id);
      return {
        ...t,
        subMode: t.suspended ? 'Suspended' : t.status === 'Closed' ? 'Closed' : sub.mode,
        daysLeft: sub.daysLeft,
        usage,
      };
    })
    .filter((t) => {
      if (q && !t.firmName.toLowerCase().includes(q) && !t.pan.toLowerCase().includes(q)) {
        return false;
      }
      if (plan && t.plan !== plan) return false;
      if (status && t.subMode !== status) return false;
      return true;
    });
}

export function getFilerTenantDetail(tenantId) {
  requireAdminPerm('View');
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) return null;

  const sub = getSubscriptionState(tenant);
  const usage = getTenantUsage(tenant.id);
  const members = db
    .get('users', [])
    .filter((u) => u.tenantId === tenant.id)
    .map(({ password: _p, ...safe }) => safe);
  const invoices = db.get('billing_invoices', []).filter((i) => i.tenantId === tenant.id);
  const activity = db.get('audit_logs', []).filter((a) => a.tenantId === tenant.id).slice(0, 20);

  return {
    ...tenant,
    subMode: tenant.suspended ? 'Suspended' : tenant.status === 'Closed' ? 'Closed' : sub.mode,
    daysLeft: sub.daysLeft,
    usage,
    members,
    invoices,
    activity,
  };
}

export function extendTenantValidity(tenantId, days, reason) {
  requireAdminPerm('Edit');
  const numDays = Number(days);
  if (!Number.isFinite(numDays) || numDays <= 0) {
    throw new Error('Days to extend must be a positive number.');
  }
  if (!reason?.trim()) {
    throw new Error('A reason is required to extend validity.');
  }
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  const baseMs = Math.max(
    Date.now(),
    tenant.subscriptionExpiresAt ? new Date(tenant.subscriptionExpiresAt).getTime() : 0
  );
  const nextExpiry = new Date(baseMs + numDays * 24 * 60 * 60 * 1000).toISOString();
  const prevExpiry = tenant.subscriptionExpiresAt || 'None';
  const updated = db.update('tenants', tenantId, { subscriptionExpiresAt: nextExpiry });

  auditService.log(
    'admin_tenant_extend_validity',
    `Extended validity of ${tenant.firmName} by +${numDays} days: ${reason.trim()}`,
    null,
    {
      entity: `Tenant (${tenant.firmName})`,
      beforeAfter: `expiry: ${String(prevExpiry).slice(0, 10)} → ${nextExpiry.slice(0, 10)}`,
    }
  );
  return updated;
}

export function closeTenantAccount(tenantId, reason) {
  requireAdminPerm('Edit');
  if (!reason?.trim()) {
    throw new Error('A reason is required to close an account.');
  }
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  const now = new Date();
  const exportExpiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const updated = db.update('tenants', tenantId, {
    status: 'Closed',
    closedAt: now.toISOString(),
    exportExpiresAt,
    closureReason: reason.trim(),
  });

  auditService.log(
    'admin_tenant_closed',
    `Closed account ${tenant.firmName} (30-day export window until ${exportExpiresAt.slice(0, 10)}): ${reason.trim()}`,
    null,
    {
      entity: `Tenant (${tenant.firmName})`,
      beforeAfter: `status: ${tenant.status || 'Active'} → Closed`,
    }
  );
  return updated;
}

export function toggleTenantSuspended(tenantId) {
  requireAdminPerm('Edit');
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  const next = !tenant.suspended;
  const updated = db.update('tenants', tenantId, { suspended: next });
  auditService.log(
    next ? 'admin_tenant_suspended' : 'admin_tenant_reactivated',
    `${next ? 'Suspended' : 'Reactivated'} tenant ${tenant.firmName}`
  );
  return updated;
}

export function updateTenantOverrides(tenantId, { plan, overrides, subscriptionExpiresAt, reason = 'Admin adjustment' }) {
  requireAdminPerm('Edit');
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  const patch = {
    ...(plan ? { plan } : {}),
    ...(overrides ? { overrides: { ...(tenant.overrides || {}), ...overrides } } : {}),
    ...(subscriptionExpiresAt ? { subscriptionExpiresAt } : {}),
  };

  if (getApprovalSettings().requireApproval) {
    const req = requestApproval({
      action: 'Change Tenant Plan',
      targetSummary: `${tenant.firmName} (${plan || tenant.plan})`,
      reason,
      payload: { tenantId, patch },
    });
    return { pendingApproval: true, request: req };
  }

  const updated = db.update('tenants', tenantId, patch);
  auditService.log('admin_tenant_override', `Updated plan/overrides for ${tenant.firmName}`);
  return { pendingApproval: false, tenant: updated };
}

export function hasActiveSupportGrant(tenantId, staffUserId, nowDate = new Date()) {
  const grants = db.get('support_grants', []);
  return grants.some(
    (g) =>
      g.tenantId === tenantId &&
      g.staffUserId === staffUserId &&
      new Date(g.expiresAt).getTime() > nowDate.getTime()
  );
}

export function requestSupportClientAccess(tenantId, reason) {
  const session = requireAdminPerm('View');
  const tenant = db.get('tenants', []).find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  if (getApprovalSettings().requireApproval) {
    const req = requestApproval({
      action: 'View Filer client data',
      targetSummary: `${tenant.firmName} (${tenant.pan})`,
      reason: reason || 'Support investigation',
      payload: { tenantId },
    });
    return { pendingApproval: true, request: req };
  }

  const now = new Date();
  const grants = db.get('support_grants', []);
  const grant = {
    id: db.generateId('sgr'),
    tenantId,
    staffUserId: session.userId,
    expiresAt: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
    createdAt: now.toISOString(),
  };
  db.set('support_grants', [grant, ...grants]);
  auditService.log('support_access_granted', `30-min support access granted for ${tenant.firmName}`);
  return { pendingApproval: false, grant };
}

export function getTenantClientsForSupport(tenantId, nowDate = new Date()) {
  const session = requireAdminPerm('View');
  if (!hasActiveSupportGrant(tenantId, session.userId, nowDate)) {
    throw new Error('Active 30-minute support access grant required (or grant expired).');
  }

  const clients = db
    .get('clients', [])
    .filter((c) => c.tenantId === tenantId)
    .map(({ portalPasswordEnc: _enc, ...safe }) => safe);

  auditService.log('support_client_data_viewed', `Support staff ${session.email} viewed client list of ${tenantId}`);
  return clients;
}
