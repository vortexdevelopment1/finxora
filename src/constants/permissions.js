export const ROLES = {
  OWNER: 'Owner',
  REVIEWER: 'Reviewer',
  STAFF: 'Staff',
  SUPER_ADMIN: 'Super Admin',
};

/**
 * Single source of truth for Finxora RBAC permissions.
 * Configurable entries check tenant.settings flags.
 */
export const PERMISSIONS = {
  'billing.manage': { roles: [ROLES.OWNER] },
  'team.manage': { roles: [ROLES.OWNER] },
  'audit.view': { roles: [ROLES.OWNER] },
  'clients.create/edit': { roles: [ROLES.OWNER, ROLES.REVIEWER, ROLES.STAFF] },
  'clients.delete': { roles: [ROLES.OWNER, ROLES.REVIEWER] },
  'credentials.view': {
    roles: [ROLES.OWNER],
    configurableRole: ROLES.REVIEWER,
    settingKey: 'reviewerCanViewCredentials',
  },
  'returns.prepare': { roles: [ROLES.OWNER, ROLES.REVIEWER, ROLES.STAFF] },
  'returns.approve': { roles: [ROLES.OWNER, ROLES.REVIEWER] },
  'returns.file': {
    roles: [ROLES.OWNER, ROLES.REVIEWER],
    configurableRole: ROLES.STAFF,
    settingKey: 'staffCanFileReturns',
  },
  'reports.viewAll': { roles: [ROLES.OWNER, ROLES.REVIEWER] },
};

export function hasPermission(user, permission, tenantSettings = {}) {
  if (!user || !permission) return false;
  if (user.role === ROLES.SUPER_ADMIN) {
    return permission.startsWith('admin.');
  }

  const rule = PERMISSIONS[permission];
  if (!rule) return false;

  if (rule.roles.includes(user.role)) return true;

  if (
    rule.configurableRole &&
    user.role === rule.configurableRole &&
    Boolean(tenantSettings?.[rule.settingKey])
  ) {
    return true;
  }

  return false;
}
