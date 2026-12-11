import { beforeEach, describe, expect, it } from 'vitest';
import * as adminBillingService from '../admin/adminBillingService';
import * as adminFilerService from '../admin/adminFilerService';
import * as staffRoleService from '../admin/staffRoleService';
import * as authService from '../authService';
import * as billingService from '../billingService';
import * as db from '../db';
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

function loginAdminByRole(roleId) {
  const staff = staffRoleService.getStaffUsers();
  const user = staff.find((u) => (u.adminRoles || []).includes(roleId));
  if (!user) throw new Error(`No admin user found for role ${roleId}`);
  return authService.quickDemoLogin(user.id);
}

describe('Finxora M12 Part A – Sections C & D (Filer Accounts, Plans, Coupons & Payments)', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
  });

  it('reflects admin plan price changes immediately in Filer checkout', () => {
    loginAdminByRole('role_super_admin');
    adminBillingService.updateAdminPlan('Professional', { priceYearly: 19999 });

    authService.quickDemoLogin('usr_sharma_owner');
    const tenant = billingService.getActiveTenant();
    const breakdown = billingService.calculateCheckoutPrice({
      tenant,
      targetPlanName: 'Professional',
      actionType: 'renewal',
      buyerState: 'Maharashtra',
    });

    expect(breakdown.baseAmount).toBe(19999);
    expect(breakdown.total).toBe(19999 + Math.round(19999 * 0.18));
  });

  it('blocks suspended tenant users from logging in', () => {
    loginAdminByRole('role_super_admin');
    const updated = adminFilerService.toggleTenantSuspended('tenant_sharma');
    expect(updated.suspended).toBe(true);

    expect(() =>
      authService.login({
        identifier: 'amit@sharmaca.in',
        password: 'Demo@123',
        portal: 'filer',
      })
    ).toThrow(/suspended/i);
  });

  it('grants support access for 30 minutes, logs client data views, and expires after 30 minutes', () => {
    const supportUser = staffRoleService
      .getStaffUsers()
      .find((u) => (u.adminRoles || []).includes('role_support_agent') || (u.adminRoles || []).includes('role_support_manager'));
    const superAdmin = staffRoleService
      .getStaffUsers()
      .find((u) => (u.adminRoles || []).includes('role_super_admin'));

    expect(supportUser).toBeTruthy();
    expect(superAdmin).toBeTruthy();

    authService.quickDemoLogin(supportUser.id);
    const reqRes = adminFilerService.requestSupportClientAccess('tenant_sharma', 'Checking return error');
    expect(reqRes.pendingApproval).toBe(true);

    // Second-user approval by Super Admin
    authService.quickDemoLogin(superAdmin.id);
    staffRoleService.resolveApproval(reqRes.request.id, 'Approve', 'Verified ticket');

    // Support user views client data within 30 minutes
    authService.quickDemoLogin(supportUser.id);
    const withinWindow = new Date(Date.now() + 10 * 60 * 1000);
    const clients = adminFilerService.getTenantClientsForSupport('tenant_sharma', withinWindow);
    expect(clients.length).toBeGreaterThan(0);

    const logs = db.get('audit_logs', []);
    expect(logs.some((l) => l.action === 'support_client_data_viewed')).toBe(true);

    // After 31 minutes, grant has expired
    const expiredWindow = new Date(Date.now() + 31 * 60 * 1000);
    expect(() => adminFilerService.getTenantClientsForSupport('tenant_sharma', expiredWindow)).toThrow();
  });

  it('prevents DevOps role from reading tenant client data', () => {
    loginAdminByRole('role_devops');
    expect(() => adminFilerService.getAllFilerTenants()).toThrow(/Access denied/i);
    expect(() => adminFilerService.getTenantClientsForSupport('tenant_sharma')).toThrow(/Access denied/i);
  });

  it('creates an approval request for coupons above 30% discount and activates upon approval', () => {
    const superAdmin = staffRoleService
      .getStaffUsers()
      .find((u) => (u.adminRoles || []).includes('role_super_admin'));
    const financeUser = staffRoleService
      .getStaffUsers()
      .find((u) => (u.adminRoles || []).includes('role_finance')) || superAdmin;

    authService.quickDemoLogin(financeUser.id);
    const res = adminBillingService.createAdminCoupon({
      code: 'MEGA40',
      type: 'percent',
      value: 40,
    });
    expect(res.pendingApproval).toBe(true);
    expect(res.coupon.active).toBe(false);

    // Inactive coupon cannot be used in Filer checkout yet
    authService.quickDemoLogin('usr_sharma_owner');
    const invalidRes = billingService.validateCoupon('MEGA40', 'Professional', 'tenant_sharma');
    expect(invalidRes.valid).toBe(false);

    // Approve by another admin (or Super Admin)
    authService.quickDemoLogin(superAdmin.id);
    staffRoleService.resolveApproval(res.request.id, 'Approve', 'Approved promo');

    authService.quickDemoLogin('usr_sharma_owner');
    const validRes = billingService.validateCoupon('MEGA40', 'Professional', 'tenant_sharma');
    expect(validRes.valid).toBe(true);
  });
});
