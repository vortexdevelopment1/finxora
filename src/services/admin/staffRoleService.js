import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';

export const ADMIN_MODULES = [
  'Dashboard',
  'Filer Accounts',
  'Subscriptions & Payments',
  'Plans & Pricing',
  'Coupons',
  'Tax Configuration',
  'Templates & Announcements',
  'Tickets',
  'Leads',
  'Reports',
  'Staff Users',
  'Roles',
  'ERI Monitor',
  'Audit Log',
  'Settings',
];

export const ADMIN_ACTIONS = ['View', 'Create', 'Edit', 'Delete', 'Assign', 'Approve', 'Export'];

export const DATA_SCOPES = ['All records', 'My team', 'Assigned to me'];

export const SENSITIVE_ACTIONS = [
  'View Filer client data',
  'Issue Refund',
  'Change Tenant Plan',
  'Delete Record',
  'Approve Coupon > 30%',
  'Approve Lead Discount',
];

function makePermMap(overrides = {}) {
  const map = {};
  ADMIN_MODULES.forEach((mod) => {
    map[mod] = {
      View: false,
      Create: false,
      Edit: false,
      Delete: false,
      Assign: false,
      Approve: false,
      Export: false,
      ...(overrides[mod] || {}),
    };
  });
  return map;
}

function fullAccessMap() {
  const overrides = {};
  ADMIN_MODULES.forEach((mod) => {
    overrides[mod] = {
      View: true,
      Create: true,
      Edit: true,
      Delete: true,
      Assign: true,
      Approve: true,
      Export: true,
    };
  });
  return makePermMap(overrides);
}

export function buildDefaultAdminRoles() {
  const now = new Date().toISOString();
  return [
    {
      id: 'role_super_admin',
      name: 'Super Admin',
      description: 'Full unrestricted access to all Enreta platform modules.',
      scope: 'All records',
      active: true,
      isSystem: true,
      permissions: fullAccessMap(),
      createdAt: now,
    },
    {
      id: 'role_ops_manager',
      name: 'Admin/Operations Manager',
      description: 'Manages daily platform operations, filers, tickets, and approvals.',
      scope: 'All records',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true, Export: true },
        'Filer Accounts': { View: true, Edit: true, Assign: true, Approve: true, Export: true },
        'Subscriptions & Payments': { View: true, Edit: true, Approve: true, Export: true },
        'Plans & Pricing': { View: true, Edit: true },
        Coupons: { View: true, Create: true, Edit: true },
        Tickets: { View: true, Create: true, Edit: true, Assign: true },
        Leads: { View: true, Assign: true },
        Reports: { View: true, Export: true },
        'Staff Users': { View: true, Create: true, Edit: true },
        Roles: { View: true },
        'ERI Monitor': { View: true },
        'Audit Log': { View: true, Export: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_sales_manager',
      name: 'Sales Manager',
      description: 'Leads CRM, demos, coupons, and sales team.',
      scope: 'My team',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        'Filer Accounts': { View: true },
        'Plans & Pricing': { View: true },
        Coupons: { View: true, Create: true },
        Leads: { View: true, Create: true, Edit: true, Assign: true, Export: true },
        Reports: { View: true, Export: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_sales_exec',
      name: 'Sales Executive',
      description: 'Works assigned leads and trial follow-ups.',
      scope: 'Assigned to me',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        Leads: { View: true, Create: true, Edit: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_support_manager',
      name: 'Support Manager',
      description: 'Oversees support tickets, escalations, and SLA.',
      scope: 'My team',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        'Filer Accounts': { View: true },
        Tickets: { View: true, Create: true, Edit: true, Assign: true, Approve: true, Export: true },
        'ERI Monitor': { View: true },
        Reports: { View: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_support_agent',
      name: 'Support Agent',
      description: 'Resolves assigned support tickets.',
      scope: 'Assigned to me',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        Tickets: { View: true, Edit: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_onboarding',
      name: 'Onboarding/Customer Success',
      description: 'Assists new CA firms with setup and training.',
      scope: 'My team',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        'Filer Accounts': { View: true, Edit: true },
        Tickets: { View: true, Create: true, Edit: true },
        Leads: { View: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_finance',
      name: 'Finance/Accounts',
      description: 'Manages subscriptions, GST invoices, refunds, and coupons.',
      scope: 'All records',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true, Export: true },
        'Filer Accounts': { View: true },
        'Subscriptions & Payments': { View: true, Create: true, Edit: true, Approve: true, Export: true },
        'Plans & Pricing': { View: true, Edit: true },
        Coupons: { View: true, Create: true, Edit: true },
        Reports: { View: true, Export: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_tax_content',
      name: 'Tax Content & Compliance',
      description: 'Maintains tax rules, due dates, and notification templates.',
      scope: 'All records',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        'Tax Configuration': { View: true, Create: true, Edit: true, Approve: true },
        'Templates & Announcements': { View: true, Create: true, Edit: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_marketing',
      name: 'Marketing',
      description: 'Manages campaigns, coupons, and announcements.',
      scope: 'All records',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        Coupons: { View: true, Create: true, Edit: true },
        'Templates & Announcements': { View: true, Create: true, Edit: true },
        Leads: { View: true, Export: true },
      }),
      createdAt: now,
    },
    {
      id: 'role_devops',
      name: 'Technical/DevOps',
      description: 'Monitors ERI gateway, logs, and system settings (no access to Filer data).',
      scope: 'All records',
      active: true,
      isSystem: false,
      permissions: makePermMap({
        Dashboard: { View: true },
        'ERI Monitor': { View: true, Edit: true, Export: true },
        'Audit Log': { View: true, Export: true },
        Settings: { View: true, Edit: true },
      }),
      createdAt: now,
    },
  ];
}

export function getAdminRoles() {
  return db.get('admin_roles', []);
}

export function getStaffUsers() {
  return db
    .get('users', [])
    .filter((u) => u.portal === 'admin')
    .map(({ password: _p, ...safe }) => safe);
}

export function hasAdminPermission(sessionOrUser, moduleName, action = 'View') {
  if (!sessionOrUser || sessionOrUser.portal !== 'admin') return false;
  const roleIds = sessionOrUser.adminRoles || [];
  if (roleIds.includes('role_super_admin') || sessionOrUser.role === 'Super Admin') {
    return true;
  }

  const roles = getAdminRoles().filter((r) => r.active && roleIds.includes(r.id));
  return roles.some((r) => Boolean(r.permissions?.[moduleName]?.[action]));
}

export function createRole({ name, description = '', scope = 'All records', permissions }) {
  if (!name?.trim()) throw new Error('Role name is required.');
  const roles = getAdminRoles();
  if (roles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())) {
    throw new Error('A role with this name already exists.');
  }

  const newRole = {
    id: db.generateId('role'),
    name: name.trim(),
    description: description.trim(),
    scope,
    active: true,
    isSystem: false,
    permissions: permissions || makePermMap(),
    createdAt: new Date().toISOString(),
  };

  db.set('admin_roles', [...roles, newRole]);
  auditService.log('admin_role_create', `Created admin role "${newRole.name}"`);
  return newRole;
}

export function updateRole(id, patch) {
  const roles = getAdminRoles();
  const target = roles.find((r) => r.id === id);
  if (!target) throw new Error('Role not found.');
  if (target.isSystem) throw new Error('Super Admin role cannot be edited.');

  const updated = db.update('admin_roles', id, patch);
  auditService.log('admin_role_update', `Updated admin role "${target.name}"`);
  return updated;
}

export function cloneRole(id) {
  const target = getAdminRoles().find((r) => r.id === id);
  if (!target) throw new Error('Role not found.');
  return createRole({
    name: `${target.name} (Copy)`,
    description: target.description,
    scope: target.scope,
    permissions: structuredClone(target.permissions),
  });
}

export function toggleRoleStatus(id) {
  const target = getAdminRoles().find((r) => r.id === id);
  if (!target) throw new Error('Role not found.');
  if (target.isSystem) throw new Error('Super Admin role cannot be deactivated.');
  const updated = db.update('admin_roles', id, { active: !target.active });
  auditService.log('admin_role_status', `${updated.active ? 'Activated' : 'Deactivated'} role "${target.name}"`);
  return updated;
}

export function deleteRole(id) {
  const target = getAdminRoles().find((r) => r.id === id);
  if (!target) throw new Error('Role not found.');
  if (target.isSystem) throw new Error('Super Admin role cannot be deleted.');

  const assignedUsers = db
    .get('users', [])
    .filter((u) => u.portal === 'admin' && (u.adminRoles || []).includes(id));
  if (assignedUsers.length > 0) {
    throw new Error(
      `Cannot delete role "${target.name}": ${assignedUsers.length} staff user(s) are currently assigned.`
    );
  }

  db.remove('admin_roles', id);
  auditService.log('admin_role_delete', `Deleted admin role "${target.name}"`);
  return true;
}

export function createStaffUser({ name, email, mobile, adminRoles = [], team = 'Operations', reportingManager = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name?.trim() || !cleanEmail) throw new Error('Name and email are required.');

  const users = db.get('users', []);
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('A user with this email already exists.');
  }

  const roles = getAdminRoles();
  const primaryRoleName =
    roles.find((r) => r.id === adminRoles[0])?.name || 'Admin Staff';

  const newUser = {
    id: db.generateId('adm'),
    tenantId: null,
    portal: 'admin',
    name: name.trim(),
    email: cleanEmail,
    mobile: String(mobile || '').trim(),
    password: 'Demo@123',
    role: primaryRoleName,
    adminRoles,
    team,
    reportingManager,
    status: 'Active',
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 1,
    lastLoginAt: null,
  };

  db.set('users', [...users, newUser]);
  auditService.log('admin_staff_create', `Created internal staff ${cleanEmail} (${primaryRoleName})`);
  const { password: _p, ...safe } = newUser;
  return safe;
}

export function toggleStaffStatus(userId) {
  const session = getSession();
  const target = db.get('users', []).find((u) => u.id === userId && u.portal === 'admin');
  if (!target) throw new Error('Staff user not found.');
  if (target.id === session?.userId) throw new Error('Cannot deactivate yourself.');

  const nextStatus = target.status === 'Deactivated' ? 'Active' : 'Deactivated';
  const updated = db.update('users', userId, { status: nextStatus });
  auditService.log('admin_staff_status', `${nextStatus} internal staff ${target.email}`);
  return updated;
}

export function resetStaffPassword(userId) {
  const target = db.get('users', []).find((u) => u.id === userId && u.portal === 'admin');
  if (!target) throw new Error('Staff user not found.');
  db.update('users', userId, { password: 'Demo@123', failedAttempts: 0, lockedUntil: null });
  auditService.log('admin_staff_pw_reset', `Reset password for internal staff ${target.email} to Demo@123`);
  return true;
}

// --- Sensitive Action Approval Queue ---

export function getApprovalSettings() {
  return db.get('admin_approval_settings', { requireApproval: true });
}

export function setRequireApproval(enabled) {
  const next = { requireApproval: Boolean(enabled) };
  db.set('admin_approval_settings', next);
  auditService.log('admin_approval_setting', `Set requireApproval = ${next.requireApproval}`);
  return next;
}

export function getApprovalRequests() {
  return db.get('admin_approvals', []);
}

export function requestApproval({ action, targetSummary, reason, payload = null }) {
  const session = getSession();
  if (!session || session.portal !== 'admin') throw new Error('Admin session required.');
  if (!reason?.trim()) throw new Error('A reason is required for sensitive actions.');

  const entry = {
    id: db.generateId('apr'),
    requesterId: session.userId,
    requesterName: session.name,
    action,
    targetSummary,
    reason: reason.trim(),
    payload,
    status: 'Pending',
    reviewerId: null,
    reviewerName: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
  };

  db.set('admin_approvals', [entry, ...getApprovalRequests()]);
  auditService.log('admin_approval_requested', `Requested approval for ${action}: ${targetSummary}`);
  return entry;
}

export function resolveApproval(id, decision) {
  const session = getSession();
  if (!session || session.portal !== 'admin') throw new Error('Admin session required.');
  const req = getApprovalRequests().find((r) => r.id === id);
  if (!req) throw new Error('Approval request not found.');
  if (req.status !== 'Pending') throw new Error('Request already resolved.');
  if (req.requesterId === session.userId) {
    throw new Error('Second-user approval required: you cannot approve or reject your own request.');
  }

  const nextStatus = decision === 'Approve' ? 'Approved' : 'Rejected';
  const now = new Date().toISOString();
  const updated = db.update('admin_approvals', id, {
    status: nextStatus,
    reviewerId: session.userId,
    reviewerName: session.name,
    reviewedAt: now,
  });

  // Side-effects when approved
  if (nextStatus === 'Approved' && req.payload) {
    if (req.action === 'View Filer client data' && req.payload.tenantId) {
      const grants = db.get('support_grants', []);
      db.set('support_grants', [
        {
          id: db.generateId('sgr'),
          tenantId: req.payload.tenantId,
          staffUserId: req.requesterId,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          createdAt: now,
        },
        ...grants,
      ]);
    } else if (req.action === 'Change Tenant Plan' && req.payload.tenantId) {
      db.update('tenants', req.payload.tenantId, req.payload.patch || {});
    } else if (req.action === 'Approve Coupon > 30%' && req.payload.couponCode) {
      const coupons = db.get('coupons', []).map((c) =>
        c.code === req.payload.couponCode ? { ...c, active: true, pendingApproval: false } : c
      );
      db.set('coupons', coupons);
    } else if (req.action === 'Issue Refund' && req.payload.orderId) {
      db.update('billing_orders', req.payload.orderId, { status: 'Refunded', refundedAt: now });
    }
  }

  if (req.action === 'Approve Lead Discount' && req.payload?.leadId) {
    const leads = db.get('crm_leads', []);
    const idx = leads.findIndex((l) => l.id === req.payload.leadId);
    if (idx !== -1) {
      const lead = leads[idx];
      leads[idx] = {
        ...lead,
        offer: lead.offer
          ? {
              ...lead.offer,
              status: nextStatus,
              reviewedBy: session.name,
              reviewedAt: now,
            }
          : null,
        updatedAt: now,
        timeline: [
          {
            id: db.generateId('ltl'),
            type: 'offer_decision',
            text: `Discount offer (${lead.offer?.discountPct || 0}% on ${lead.offer?.plan || ''}) ${nextStatus} by ${session.name}.`,
            by: session.name,
            at: now,
          },
          ...(lead.timeline || []),
        ],
      };
      db.set('crm_leads', leads);
    }
  }

  auditService.log('admin_approval_resolved', `${nextStatus} request ${id} (${req.action})`);
  return updated;
}
