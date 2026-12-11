import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as clientService from '../clientService';
import * as returnService from '../returnService';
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

describe('Finxora M5 Return Preparation Wizard', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoData();
  });

  it('suggests correct ITR form across 6 scenarios', () => {
    expect(returnService.suggestItrForm('Individual', {}).itrForm).toBe('ITR-1');
    expect(returnService.suggestItrForm('Individual', { hasCapitalGains: true }).itrForm).toBe('ITR-2');
    expect(returnService.suggestItrForm('Individual', { hasBusinessIncome: true, presumptiveOnly: true }).itrForm).toBe('ITR-4');
    expect(returnService.suggestItrForm('Individual', { hasBusinessIncome: true, presumptiveOnly: false }).itrForm).toBe('ITR-3');
    expect(returnService.suggestItrForm('LLP', {}).itrForm).toBe('ITR-5');
    expect(returnService.suggestItrForm('Company', {}).itrForm).toBe('ITR-6');
  });

  it('blocks duplicate return for same client + AY + returnType', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const clients = clientService.getClients();
    const targetClient = clients[12]; // does not have AY 2026-27 return yet

    const created = returnService.createReturn({
      clientId: targetClient.id,
      ay: 'AY 2026-27',
      returnType: 'Original',
      itrForm: 'ITR-1',
    });
    expect(created.status).toBe('Draft');

    expect(() =>
      returnService.createReturn({
        clientId: targetClient.id,
        ay: 'AY 2026-27',
        returnType: 'Original',
        itrForm: 'ITR-1',
      })
    ).toThrow(/already exists/i);
  });

  it('prevents Staff from approving and requires comment for send-back', () => {
    authService.quickDemoLogin('usr_sharma_staff');
    const returns = returnService.getReturns();
    const inReview = returns.find((r) => r.status === 'In Review');

    expect(() => returnService.approveReturn(inReview.id)).toThrow(
      /Only Reviewers and Owners/i
    );

    authService.quickDemoLogin('usr_sharma_reviewer');
    expect(() => returnService.sendBackToDraft(inReview.id, '')).toThrow(
      /comment is required/i
    );

    const sentBack = returnService.sendBackToDraft(inReview.id, 'Verify Form 16 TDS.');
    expect(sentBack.status).toBe('Draft');
    expect(sentBack.comments.some((c) => c.text.includes('Verify Form 16 TDS'))).toBe(true);
  });

  it('treats Approved returns as read-only', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const returns = returnService.getReturns();
    const approved = returns.find((r) => r.status === 'Approved');

    expect(returnService.isReturnReadOnly(approved)).toBe(true);
    expect(() =>
      returnService.saveReturnData(approved.id, { data: approved.data })
    ).toThrow(/cannot be edited/i);
  });

  it('expires record lock after 10 minutes', () => {
    const expiredTime = new Date(Date.now() - returnService.LOCK_EXPIRY_MS - 5000).toISOString();
    const activeTime = new Date(Date.now() - 60 * 1000).toISOString();

    const retExpired = { id: 'r1', lockedBy: 'usr_other', lockedAt: expiredTime };
    const retActive = { id: 'r2', lockedBy: 'usr_other', lockedAt: activeTime };

    expect(returnService.isLockActive(retExpired, 'usr_me')).toBe(false);
    expect(returnService.isLockActive(retActive, 'usr_me')).toBe(true);
  });
});
