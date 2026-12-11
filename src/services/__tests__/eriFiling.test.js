import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as db from '../db';
import * as eriClient from '../eri/eriClient';
import * as filingService from '../filingService';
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

describe('Finxora M8 Mock ERI Filing, Verification & Queue', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoData();
    eriClient.setEriConfig({
      failureRate: 0,
      portalDown: false,
      minDelayMs: 0,
      maxDelayMs: 0,
    });
  });

  it('cannot file a non-Approved return', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const draft = returnService.getReturns().find((r) => r.status === 'Draft');

    await expect(
      filingService.fileSingleReturn(draft.id, { backoffMs: [0, 0, 0] })
    ).rejects.toThrow(/Only Approved returns can be filed/i);
  });

  it('blocks filing when ERI consent is inactive or no refund bank exists', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const approved = returnService.getReturns().find((r) => r.status === 'Approved');

    // Inactive consent
    db.update('clients', approved.clientId, { eriConsent: 'Pending' });
    await expect(
      filingService.fileSingleReturn(approved.id, { backoffMs: [0, 0, 0] })
    ).rejects.toThrow(/consent/i);

    // Restore consent, remove refund bank
    db.update('clients', approved.clientId, { eriConsent: 'Active', bankAccounts: [] });
    await expect(
      filingService.fileSingleReturn(approved.id, { backoffMs: [0, 0, 0] })
    ).rejects.toThrow(/Refund Account/i);
  });

  it('stops retrying after 3 attempts and returns a 15-digit ack number on success', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const approved = returnService.getReturns().find((r) => r.status === 'Approved');
    db.update('clients', approved.clientId, { eriConsent: 'Active' });

    // Force failure across all 3 attempts
    eriClient.setEriConfig({ failureRate: 1 });
    await expect(
      filingService.fileSingleReturn(approved.id, { backoffMs: [0, 0, 0] })
    ).rejects.toThrow();

    const submitLogs = eriClient
      .getEriLogs()
      .filter((l) => l.returnId === approved.id && l.endpoint.includes('/submit'));
    expect(submitLogs.length).toBe(3);

    // Now succeed and verify 15-digit ack number
    eriClient.setEriConfig({ failureRate: 0 });
    const filed = await filingService.fileSingleReturn(approved.id, { backoffMs: [0, 0, 0] });
    expect(filed.status).toBe('Filed');
    expect(filed.ackNumber).toMatch(/^\d{15}$/);
  });

  it('only Filed returns can be verified and API logs never contain passwords or OTPs', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const draft = returnService.getReturns().find((r) => r.status === 'Draft');
    await expect(
      filingService.verifyReturn(draft.id, { mode: 'Aadhaar OTP', otp: '123456' })
    ).rejects.toThrow(/Only Filed returns/i);

    const filed = returnService.getReturns().find((r) => r.status === 'Filed');
    const verified = await filingService.verifyReturn(filed.id, {
      mode: 'Aadhaar OTP',
      otp: '998877',
    });
    expect(verified.status).toBe('Verified');

    const logsJson = JSON.stringify(eriClient.getEriLogs());
    expect(logsJson).not.toContain('998877');
    expect(logsJson).not.toContain('Demo@123');
    expect(logsJson).toContain('[REDACTED]');
  });

  it('resumes persisted bulk filing queue after simulated reload', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const approved = returnService.getReturns().find((r) => r.status === 'Approved');
    db.update('clients', approved.clientId, { eriConsent: 'Active' });

    // Simulate an interrupted queue item left in 'Running' state before reload
    filingService.enqueueReturns([approved.id]);
    const q = filingService.getFilingQueue();
    db.update('filing_queue', q[0].id, { state: 'Running' });

    const finalQueue = await filingService.processFilingQueue({ backoffMs: [0, 0, 0] });
    expect(finalQueue[0].state).toBe('Filed');
    expect(returnService.getReturnById(approved.id).status).toBe('Filed');
  });
});
