import { hasPermission, ROLES } from '../constants/permissions';
import * as auditService from './auditService';
import { getSession } from './authService';
import * as db from './db';
import { getPlanLimits } from './plans';

function requireTenantSession() {
  const session = getSession();
  if (!session || !session.tenantId) {
    throw new Error('Authentication required.');
  }
  return session;
}

function sanitizeUser(user) {
  const { password: _password, ...safe } = user;
  return safe;
}

export function getTenant() {
  const session = requireTenantSession();
  const tenants = db.get('tenants', []);
  const tenant = tenants.find((t) => t.id === session.tenantId);
  if (!tenant) throw new Error('Tenant not found.');
  return tenant;
}

export function getTeamMembers() {
  const session = requireTenantSession();
  const users = db.get('users', []);
  return users.filter((u) => u.tenantId === session.tenantId).map(sanitizeUser);
}

export function inviteMember({ name, email, role }) {
  const session = requireTenantSession();
  const tenant = getTenant();

  if (!hasPermission(session, 'team.manage', tenant.settings)) {
    throw new Error('Only Firm Owners can invite team members.');
  }

  const members = getTeamMembers();
  const planLimit = tenant.memberLimit || getPlanLimits(tenant.plan).memberLimit;
  if (members.length >= planLimit) {
    throw new Error(
      `${tenant.plan} plan limit reached (${members.length}/${planLimit} members). Upgrade your plan to add more members.`
    );
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Valid member name and email are required.');
  }
  if (![ROLES.OWNER, ROLES.REVIEWER, ROLES.STAFF].includes(role)) {
    throw new Error('Invalid role selected.');
  }

  const allUsers = db.get('users', []);
  if (allUsers.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('A user with this email already exists.');
  }

  const inviteToken = db.generateId('inv');
  const newMember = {
    id: db.generateId('usr'),
    tenantId: session.tenantId,
    portal: 'filer',
    name: name.trim(),
    email: cleanEmail,
    mobile: '',
    password: 'Demo@123',
    role,
    status: 'Invited',
    inviteToken,
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 1,
    lastLoginAt: null,
  };

  db.set('users', [...allUsers, newMember]);
  auditService.log('team_invite', `Invited ${cleanEmail} as ${role}`);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://finxora.in';
  return {
    member: sanitizeUser(newMember),
    inviteLink: `${origin}/filer/login?invite=${inviteToken}`,
  };
}

export function changeMemberRole(memberId, newRole) {
  const session = requireTenantSession();
  const tenant = getTenant();

  if (!hasPermission(session, 'team.manage', tenant.settings)) {
    throw new Error('Only Firm Owners can change member roles.');
  }
  if (![ROLES.OWNER, ROLES.REVIEWER, ROLES.STAFF].includes(newRole)) {
    throw new Error('Invalid role.');
  }

  const users = db.get('users', []);
  const target = users.find((u) => u.id === memberId && u.tenantId === session.tenantId);
  if (!target) {
    throw new Error('Team member not found in your firm.');
  }
  if (target.id === session.userId) {
    throw new Error('You cannot change your own role.');
  }

  const updated = db.update('users', memberId, { role: newRole });
  auditService.log('role_change', `Changed ${target.email} role from ${target.role} to ${newRole}`);
  return sanitizeUser(updated);
}

export function toggleMemberStatus(memberId) {
  const session = requireTenantSession();
  const tenant = getTenant();

  if (!hasPermission(session, 'team.manage', tenant.settings)) {
    throw new Error('Only Firm Owners can change member status.');
  }

  const users = db.get('users', []);
  const target = users.find((u) => u.id === memberId && u.tenantId === session.tenantId);
  if (!target) {
    throw new Error('Team member not found in your firm.');
  }
  if (target.id === session.userId) {
    throw new Error('You cannot deactivate your own account.');
  }

  const nextStatus = target.status === 'Deactivated' ? 'Active' : 'Deactivated';
  const updated = db.update('users', memberId, {
    status: nextStatus,
    tokenVersion: (target.tokenVersion || 1) + (nextStatus === 'Deactivated' ? 1 : 0),
  });

  auditService.log(
    nextStatus === 'Deactivated' ? 'member_deactivate' : 'member_reactivate',
    `${nextStatus} ${target.email}`
  );
  return sanitizeUser(updated);
}

export function updateTenantSettings(patch) {
  const session = requireTenantSession();
  const tenant = getTenant();

  if (!hasPermission(session, 'team.manage', tenant.settings)) {
    throw new Error('Only Firm Owners can update firm permission settings.');
  }

  const nextSettings = { ...tenant.settings, ...patch };
  const updated = db.update('tenants', tenant.id, { settings: nextSettings });
  auditService.log('settings_update', `Updated permission settings: ${JSON.stringify(patch)}`);
  return updated;
}
