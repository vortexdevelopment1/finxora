import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as billingService from '../billingService';
import * as clientService from '../clientService';
import * as db from '../db';
import * as documentService from '../documentService';
import * as eriClient from '../eri/eriClient';
import * as filingService from '../filingService';
import * as mockGateway from '../payments/mockGateway';
import { getPlanLimits } from '../plans';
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

describe('Finxora M11 Subscription, Billing, Mock Gateway & GST Invoices', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
    eriClient.setEriConfig({ failureRate: 0, portalDown: false, minDelayMs: 0, maxDelayMs: 0 });
  });

  it('calculates pro-rata upgrade amount and CGST+SGST vs IGST split', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const now = new Date('2026-07-01T00:00:00Z');
    const expiry = new Date(now.getTime() + 182 * 24 * 60 * 60 * 1000).toISOString();
    db.update('tenants', 'tenant_sharma', { subscriptionExpiresAt: expiry });

    const tenant = billingService.getActiveTenant();
    // Professional (14,999) -> Enterprise (39,999), diff = 25,000, remaining = 182d
    const expectedBase = Math.round((25000 * 182) / 365);

    const sameState = billingService.calculateCheckoutPrice({
      tenant,
      targetPlanName: 'Enterprise',
      actionType: 'upgrade',
      buyerState: 'Maharashtra',
      nowDate: now,
    });
    expect(sameState.baseAmount).toBe(expectedBase);
    expect(sameState.cgst).toBe(Math.round(expectedBase * 0.09));
    expect(sameState.sgst).toBe(Math.round(expectedBase * 0.09));
    expect(sameState.igst).toBe(0);

    const otherState = billingService.calculateCheckoutPrice({
      tenant,
      targetPlanName: 'Enterprise',
      actionType: 'upgrade',
      buyerState: 'Gujarat',
      nowDate: now,
    });
    expect(otherState.cgst).toBe(0);
    expect(otherState.sgst).toBe(0);
    expect(otherState.igst).toBe(Math.round(expectedBase * 0.18));
  });

  it('validates coupon expiry, max uses, and plan restrictions', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    expect(billingService.validateCoupon('FINX20', 'Professional', 'tenant_sharma').valid).toBe(true);
    expect(billingService.validateCoupon('CA500', 'Solo', 'tenant_sharma').valid).toBe(false);
    expect(billingService.validateCoupon('EXPIRED10', 'Professional', 'tenant_sharma').valid).toBe(false);

    // Exhaust maxUses on FINX20
    const coupons = db.get('coupons', []).map((c) => (c.code === 'FINX20' ? { ...c, usedCount: c.maxUses } : c));
    db.set('coupons', coupons);
    expect(billingService.validateCoupon('FINX20', 'Professional', 'tenant_sharma').valid).toBe(false);
  });

  it('enforces webhook idempotency (same eventId twice does not extend twice or duplicate invoice)', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const ord = mockGateway.createOrder({
      tenantId: 'tenant_sharma',
      targetPlanName: 'Professional',
      actionType: 'renewal',
    });

    const first = mockGateway.handlePaymentWebhook({
      eventId: 'evt_fixed_123',
      orderId: ord.id,
      status: 'Success',
      method: 'UPI',
    });
    const expiryAfterFirst = billingService.getActiveTenant().subscriptionExpiresAt;

    const second = mockGateway.handlePaymentWebhook({
      eventId: 'evt_fixed_123',
      orderId: ord.id,
      status: 'Success',
      method: 'UPI',
    });

    expect(first.idempotentSkip).toBe(false);
    expect(second.idempotentSkip).toBe(true);
    expect(billingService.getActiveTenant().subscriptionExpiresAt).toBe(expiryAfterFirst);
    expect(billingService.getBillingInvoices('tenant_sharma').length).toBe(1);
  });

  it('generates sequential invoice numbers per FY and resets on new FY', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const o1 = mockGateway.createOrder({ tenantId: 'tenant_sharma', targetPlanName: 'Professional', actionType: 'renewal' });
    const o2 = mockGateway.createOrder({ tenantId: 'tenant_sharma', targetPlanName: 'Professional', actionType: 'renewal' });
    const o3 = mockGateway.createOrder({ tenantId: 'tenant_sharma', targetPlanName: 'Professional', actionType: 'renewal' });

    const r1 = mockGateway.handlePaymentWebhook({ eventId: 'e1', orderId: o1.id, status: 'Success', invoiceDate: new Date('2026-06-15') });
    const r2 = mockGateway.handlePaymentWebhook({ eventId: 'e2', orderId: o2.id, status: 'Success', invoiceDate: new Date('2026-11-20') });
    const r3 = mockGateway.handlePaymentWebhook({ eventId: 'e3', orderId: o3.id, status: 'Success', invoiceDate: new Date('2027-04-05') });

    expect(r1.invoice.invoiceNumber).toBe('FINX/2026-27/0001');
    expect(r2.invoice.invoiceNumber).toBe('FINX/2026-27/0002');
    expect(r3.invoice.invoiceNumber).toBe('FINX/2027-28/0001');
  });

  it('allows writes in Grace period, blocks filing & upload in ReadOnly, but allows downloads', async () => {
    authService.quickDemoLogin('usr_sharma_owner');

    // Grace period (-3 days) -> writable
    billingService.setTenantExpiryDaysFromNow(-3);
    expect(billingService.getSubscriptionState(billingService.getActiveTenant()).mode).toBe('Grace');
    expect(() => billingService.assertWritable()).not.toThrow();

    // Read-only (-10 days, past 7-day grace) -> blocks filing & upload, allows read/download
    billingService.setTenantExpiryDaysFromNow(-10);
    expect(billingService.getSubscriptionState(billingService.getActiveTenant()).mode).toBe('ReadOnly');

    const approved = returnService.getReturns().find((r) => r.status === 'Approved');
    await expect(filingService.fileSingleReturn(approved.id, { backoffMs: [0, 0, 0] })).rejects.toThrow(
      /read-only mode/i
    );
    await expect(
      documentService.uploadDocument({
        file: { name: 'test.pdf', type: 'application/pdf', size: 500 },
        ay: 'AY 2025-26',
        category: 'Form 16',
      })
    ).rejects.toThrow(/read-only mode/i);

    // Download / read still works
    const docs = documentService.getDocuments();
    expect(docs.length).toBeGreaterThan(0);
    expect(await documentService.getDocumentBlob(docs[0].id)).not.toBeNull();
  });

  it('uses per-tenant override limits over plan defaults and blocks downgrade when usage exceeds', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    // Tenant has 18 seeded clients & 3 members; Solo allows 1 member -> downgrade blocked
    expect(() =>
      billingService.calculateCheckoutPrice({
        tenant: billingService.getActiveTenant(),
        targetPlanName: 'Solo',
        actionType: 'downgrade',
      })
    ).toThrow(/Cannot downgrade to Solo/i);

    // Override clientLimit to 18 -> clientService usage reflects override
    db.update('tenants', 'tenant_sharma', { overrides: { clientLimit: 18 } });
    expect(clientService.getClientUsage().limit).toBe(18);
    expect(clientService.getClientUsage().isFull).toBe(true);
  });

  it('resets GST invoice number to 0001 in a new financial year and applies tenant override in getPlanLimits', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const order1 = mockGateway.createOrder({
      tenantId: 'tenant_sharma',
      targetPlanName: 'Enterprise',
      actionType: 'upgrade',
    });
    const res1 = mockGateway.handlePaymentWebhook({
      eventId: 'evt_fy_1',
      orderId: order1.id,
      status: 'Success',
      invoiceDate: new Date('2026-06-15T00:00:00Z'), // FY 2026-27
    });
    expect(res1.invoice.invoiceNumber).toBe('FINX/2026-27/0001');

    const order2 = mockGateway.createOrder({
      tenantId: 'tenant_sharma',
      targetPlanName: 'Enterprise',
      actionType: 'renewal',
    });
    const res2 = mockGateway.handlePaymentWebhook({
      eventId: 'evt_fy_2',
      orderId: order2.id,
      status: 'Success',
      invoiceDate: new Date('2027-04-02T00:00:00Z'), // New FY 2027-28 -> resets to 0001
    });
    expect(res2.invoice.invoiceNumber).toBe('FINX/2027-28/0001');

    const tenant = { plan: 'Professional', overrides: { memberLimit: 25, clientLimit: 999 } };
    const limits = getPlanLimits('Professional', tenant);
    expect(limits.memberLimit).toBe(25);
    expect(limits.clientLimit).toBe(999);
  });
});
