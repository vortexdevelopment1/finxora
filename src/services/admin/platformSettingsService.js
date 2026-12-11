import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';
import { hasAdminPermission } from './staffRoleService';

export const DEFAULT_PLATFORM_SETTINGS = {
  sessionTimeoutMinutes: 30,
  maxUploadSizeMb: 5,
  gracePeriodDays: 7,
  leadDiscountLimitPct: 15,
  requireApproval: true,
  maintenanceEnabled: false,
  maintenanceText: 'Scheduled maintenance is in progress. Please save your work periodically.',
};

export function getPlatformSettings() {
  const saved = db.get('platform_settings', {});
  const approvalSaved = db.get('admin_approval_settings', null);
  return {
    ...DEFAULT_PLATFORM_SETTINGS,
    ...saved,
    requireApproval:
      approvalSaved && typeof approvalSaved.requireApproval === 'boolean'
        ? approvalSaved.requireApproval
        : saved.requireApproval ?? DEFAULT_PLATFORM_SETTINGS.requireApproval,
  };
}

export function updatePlatformSettings(patch) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Settings', 'Edit')) {
    throw new Error('Access denied: missing Settings (Edit) permission.');
  }

  const prev = getPlatformSettings();
  const next = {
    ...prev,
    ...patch,
    sessionTimeoutMinutes: Math.max(1, Number(patch.sessionTimeoutMinutes ?? prev.sessionTimeoutMinutes) || 30),
    maxUploadSizeMb: Math.max(1, Number(patch.maxUploadSizeMb ?? prev.maxUploadSizeMb) || 5),
    gracePeriodDays: Math.max(0, Number(patch.gracePeriodDays ?? prev.gracePeriodDays ?? 7)),
    leadDiscountLimitPct: Math.max(0, Math.min(100, Number(patch.leadDiscountLimitPct ?? prev.leadDiscountLimitPct ?? 15))),
  };

  db.set('platform_settings', next);
  db.set('admin_approval_settings', { requireApproval: Boolean(next.requireApproval) });

  auditService.log(
    'admin_settings_update',
    'Updated platform settings',
    null,
    {
      entity: 'Platform Settings',
      beforeAfter: `Timeout: ${prev.sessionTimeoutMinutes}m→${next.sessionTimeoutMinutes}m, Upload: ${prev.maxUploadSizeMb}MB→${next.maxUploadSizeMb}MB, Grace: ${prev.gracePeriodDays}d→${next.gracePeriodDays}d, Approval: ${prev.requireApproval}→${next.requireApproval}`,
    }
  );

  return next;
}
