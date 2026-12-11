import { beforeEach, describe, expect, it } from 'vitest';
import * as adminDashboardService from '../admin/adminDashboardService';
import * as staffRoleService from '../admin/staffRoleService';
import * as authService from '../authService';
import { resetDemoData } from '../seed';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('Finxora M12 Part A – Super Admin Roles, Staff, Approvals & Dashboard', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
  });

  it('denies Technical/DevOps access to Filer Accounts while allowing ERI Monitor', () => {
    const { session } = authService.quickDemoLogin('usr_enreta_devops');
    expect(staffRoleService.hasAdminPermission(session, 'Filer Accounts', 'View')).toBe(false);
    expect(staffRoleService.hasAdminPermission(session, 'ERI Monitor', 'View')).toBe(true);
  });

  it('prevents editing/deleting Super Admin role and blocks deleting a role with assigned users', () => {
    authService.quickDemoLogin('usr_enreta_admin');

    expect(() => staffRoleService.updateRole('role_super_admin', { name: 'Hacked' })).toThrow(
      /Super Admin role cannot be edited/i
    );
    expect(() => staffRoleService.deleteRole('role_super_admin')).toThrow(
      /Super Admin role cannot be deleted/i
    );
    expect(() => staffRoleService.deleteRole('role_ops_manager')).toThrow(
      /staff user\(s\) are currently assigned/i
    );

    // Unassigned cloned role can be deleted cleanly
    const cloned = staffRoleService.cloneRole('role_devops');
    expect(staffRoleService.deleteRole(cloned.id)).toBe(true);
  });

  it('enforces second-user approval on sensitive action queue', () => {
    authService.quickDemoLogin('usr_enreta_ops');
    const req = staffRoleService.requestApproval({
      action: 'Issue Refund',
      targetSummary: 'Sharma & Associates – ₹1,500',
      reason: 'Duplicate payment',
    });

    // Same requester cannot approve own request
    expect(() => staffRoleService.resolveApproval(req.id, 'Approve')).toThrow(
      /Second-user approval required/i
    );

    // Second admin user approves successfully
    authService.quickDemoLogin('usr_enreta_admin');
    const approved = staffRoleService.resolveApproval(req.id, 'Approve');
    expect(approved.status).toBe('Approved');
    expect(approved.reviewerId).toBe('usr_enreta_admin');
  });

  it('computes accurate Admin Dashboard KPIs and MRR/ARR from seeded tenants', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    const dash = adminDashboardService.getAdminDashboardData('AY 2025-26');

    expect(dash.kpis.totalAccounts).toBe(2);
    expect(dash.kpis.activePaid).toBe(2);
    // 2 Professional tenants @ ₹14,999/yr = ₹29,998 ARR
    expect(dash.kpis.arr).toBe(29998);
    expect(dash.kpis.mrr).toBe(Math.round(29998 / 12));
    expect(dash.kpis.eriSuccessRate).toBe(100);
  });
});
