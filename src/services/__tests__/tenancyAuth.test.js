import { beforeEach, describe, expect, it } from 'vitest';
import { hasPermission, ROLES } from '../../constants/permissions';
import * as authService from '../authService';
import { resetDemoData } from '../seed';
import * as teamService from '../teamService';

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

describe('Finxora M2 & M3 Tenancy, RBAC, and Lockout', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoData();
  });

  it('tenant A cannot read tenant B users', () => {
    // Sign in as Sharma & Associates Owner (tenant_sharma)
    authService.quickDemoLogin('usr_sharma_owner');
    const members = teamService.getTeamMembers();

    expect(members.length).toBeGreaterThan(0);
    expect(members.every((m) => m.tenantId === 'tenant_sharma')).toBe(true);
    expect(members.some((m) => m.tenantId === 'tenant_mehta')).toBe(false);
    expect(members.some((m) => m.email === 'vikram@mehtatax.in')).toBe(false);
  });

  it('Staff cannot pass returns.approve permission check', () => {
    const staffUser = { id: 'u1', role: ROLES.STAFF, portal: 'filer' };
    const reviewerUser = { id: 'u2', role: ROLES.REVIEWER, portal: 'filer' };
    const ownerUser = { id: 'u3', role: ROLES.OWNER, portal: 'filer' };

    expect(hasPermission(staffUser, 'returns.approve')).toBe(false);
    expect(hasPermission(reviewerUser, 'returns.approve')).toBe(true);
    expect(hasPermission(ownerUser, 'returns.approve')).toBe(true);
  });

  it('locked account cannot log in after 5 wrong password attempts', () => {
    for (let i = 0; i < 4; i += 1) {
      expect(() =>
        authService.login({
          identifier: 'amit@sharmaca.in',
          password: 'WrongPassword!',
          portal: 'filer',
        })
      ).toThrow(/attempts? remaining/);
    }

    // 5th wrong attempt triggers 15-min lockout
    expect(() =>
      authService.login({
        identifier: 'amit@sharmaca.in',
        password: 'WrongPassword!',
        portal: 'filer',
      })
    ).toThrow(/Account locked for 15 minutes/);

    // Subsequent attempt even with the CORRECT password is blocked
    expect(() =>
      authService.login({
        identifier: 'amit@sharmaca.in',
        password: 'Demo@123',
        portal: 'filer',
      })
    ).toThrow(/Account is locked/);
  });
});
