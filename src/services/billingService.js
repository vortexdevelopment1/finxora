import { BILLING_CONFIG } from '../constants/billingConfig';
import { getPlatformSettings } from './admin/platformSettingsService';
import * as auditService from './auditService';
import { getSession } from './authService';
import * as blobStore from './blobStore';
import * as db from './db';
import * as messagingService from './messagingService';
import * as notificationService from './notificationService';
import { getAllPlans, getPlanLimits } from './plans';

const DAY_MS = 24 * 60 * 60 * 1000;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function getTenantById(tenantId) {
  return db.get('tenants', []).find((t) => t.id === tenantId) || null;
}

export function getActiveTenant() {
  const session = getSession();
  if (!session?.tenantId) return null;
  return getTenantById(session.tenantId);
}

export function getSubscriptionState(tenant, nowDate = new Date()) {
  if (!tenant) return { mode: 'ReadOnly', daysLeft: -999, expiresAt: null };
  if (tenant.status === 'Closed') {
    const exp = tenant.exportExpiresAt ? new Date(tenant.exportExpiresAt) : nowDate;
    const exportDaysLeft = Math.max(0, Math.ceil((exp.getTime() - nowDate.getTime()) / DAY_MS));
    return {
      mode: 'ClosedReadOnly',
      daysLeft: exportDaysLeft,
      exportExpiresAt: tenant.exportExpiresAt || null,
      closedAt: tenant.closedAt || null,
      expiresAt: tenant.exportExpiresAt || null,
    };
  }
  const expiresAt = tenant.subscriptionExpiresAt || tenant.trialEndsAt;
  if (!expiresAt) return { mode: 'Active', daysLeft: 365, expiresAt: null };

  const gracePeriodDays = getPlatformSettings().gracePeriodDays;
  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - nowDate.getTime()) / DAY_MS);
  if (daysLeft > 0) {
    return {
      mode: tenant.plan === 'Trial' ? 'Trial' : 'Active',
      daysLeft,
      expiresAt,
    };
  }
  if (daysLeft >= -gracePeriodDays) {
    return {
      mode: 'Grace',
      daysLeft,
      graceDaysLeft: gracePeriodDays + daysLeft,
      expiresAt,
    };
  }
  return {
    mode: 'ReadOnly',
    daysLeft,
    expiresAt,
  };
}

/**
 * Enforces read-only mode across all mutating services.
 */
export function assertWritable() {
  const session = getSession();
  if (!session || session.portal === 'admin' || !session.tenantId) return;
  const tenant = getTenantById(session.tenantId);
  const state = getSubscriptionState(tenant);
  if (state.mode === 'ClosedReadOnly') {
    throw new Error(
      'Account is closed (read-only 30-day export window). Only data export is permitted.'
    );
  }
  if (state.mode === 'ReadOnly') {
    throw new Error(
      'Subscription expired and grace period ended. Workspace is in read-only mode. Renew to continue.'
    );
  }
}

export async function exportAllTenantDataZip() {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  const tenant = getTenantById(session.tenantId);

  const clients = db
    .get('clients', [])
    .filter((c) => c.tenantId === session.tenantId)
    .map(({ portalPasswordEnc: _enc, ...safe }) => safe);
  const returns = db.get('returns', []).filter((r) => r.tenantId === session.tenantId);
  const docs = db.get('documents', []).filter((d) => d.tenantId === session.tenantId);

  const csvHeaders = ['id', 'pan', 'name', 'status', 'mobile', 'email', 'groupTag', 'eriConsent'];
  const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csvRows = [
    csvHeaders.join(','),
    ...clients.map((c) => csvHeaders.map((h) => csvEscape(c[h])).join(',')),
  ].join('\n');

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('clients.csv', csvRows);
  zip.file('returns.json', JSON.stringify(returns, null, 2));

  const docsFolder = zip.folder('documents');
  let blobCount = 0;
  for (const doc of docs) {
    const raw = await blobStore.getBlob(doc.blobKey);
    if (raw) {
      docsFolder.file(`${doc.ay || 'AY'}_${doc.category || 'Doc'}_${doc.name}`, raw);
      blobCount += 1;
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  auditService.log('tenant_data_export_all', `Exported all tenant data ZIP (${clients.length} clients, ${returns.length} returns, ${blobCount} docs)`);

  return {
    blob: zipBlob,
    filename: `finxora-export-${(tenant?.firmName || 'firm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`,
    counts: { clients: clients.length, returns: returns.length, documents: blobCount },
  };
}

export function getTenantUsage(tenantId) {
  const tenant = getTenantById(tenantId);
  const limits = getPlanLimits(tenant?.plan, tenant);
  const membersCount = db.get('users', []).filter((u) => u.tenantId === tenantId).length;
  const clientsCount = db.get('clients', []).filter((c) => c.tenantId === tenantId).length;
  const storageBytes = db
    .get('documents', [])
    .filter((d) => d.tenantId === tenantId)
    .reduce((s, d) => s + (Number(d.size) || 0), 0);
  const returnsCount = db.get('returns', []).filter((r) => r.tenantId === tenantId).length;

  return {
    membersCount,
    memberLimit: limits.memberLimit,
    clientsCount,
    clientLimit: limits.clientLimit,
    storageBytes,
    storageLimitBytes: limits.storageLimitBytes,
    returnsCount,
    features: limits.features,
  };
}

export function validateGstin(gstin) {
  if (!gstin?.trim()) return '';
  return GSTIN_REGEX.test(gstin.trim().toUpperCase())
    ? ''
    : 'Invalid 15-character GSTIN format.';
}

export function validateCoupon(code, planName, tenantId, nowDate = new Date()) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { valid: false, error: 'Enter a coupon code.' };

  const coupons = db.get('coupons', []);
  const coupon = coupons.find((c) => c.code === clean);
  if (!coupon) return { valid: false, error: 'Coupon code not found.' };
  if (coupon.active === false) {
    return { valid: false, error: 'This coupon is inactive or awaiting approval.' };
  }

  const today = nowDate.toISOString().slice(0, 10);
  if (today < coupon.validFrom || today > coupon.validTo) {
    return { valid: false, error: 'This coupon has expired or is not active yet.' };
  }
  if (coupon.usedCount >= coupon.maxUses) {
    return { valid: false, error: 'Coupon maximum redemption limit reached.' };
  }
  if ((coupon.usedByTenants || []).includes(tenantId)) {
    return { valid: false, error: 'You have already used this coupon for your firm.' };
  }
  if (coupon.allowedPlans?.length && !coupon.allowedPlans.includes(planName)) {
    return {
      valid: false,
      error: `Coupon ${clean} is only valid for: ${coupon.allowedPlans.join(', ')}.`,
    };
  }

  return { valid: true, coupon };
}

export function calculateCheckoutPrice({
  tenant,
  targetPlanName,
  actionType = 'upgrade',
  couponCode = '',
  buyerState = BILLING_CONFIG.state,
  nowDate = new Date(),
}) {
  const plans = getAllPlans();
  const targetPlan = plans[targetPlanName];
  if (!targetPlan) throw new Error('Invalid plan selected.');

  const currentLimits = getPlanLimits(tenant.plan, tenant);
  const subState = getSubscriptionState(tenant, nowDate);
  const remainingDays = Math.max(0, subState.daysLeft);

  if (actionType === 'downgrade') {
    const usage = getTenantUsage(tenant.id);
    if (usage.membersCount > targetPlan.memberLimit) {
      throw new Error(
        `Cannot downgrade to ${targetPlanName}: you have ${usage.membersCount} members (limit ${targetPlan.memberLimit}).`
      );
    }
    if (usage.clientsCount > targetPlan.clientLimit) {
      throw new Error(
        `Cannot downgrade to ${targetPlanName}: you have ${usage.clientsCount} clients (limit ${targetPlan.clientLimit}).`
      );
    }
    if (usage.storageBytes > targetPlan.storageLimitBytes) {
      throw new Error(`Cannot downgrade to ${targetPlanName}: storage usage exceeds plan limit.`);
    }
  }

  let baseAmount = targetPlan.priceYearly;
  if (actionType === 'upgrade') {
    const diff = Math.max(0, targetPlan.priceYearly - currentLimits.priceYearly);
    baseAmount = Math.round((diff * remainingDays) / 365);
  }

  let couponDiscount = 0;
  let appliedCoupon = null;
  if (couponCode?.trim()) {
    const res = validateCoupon(couponCode, targetPlanName, tenant.id, nowDate);
    if (!res.valid) throw new Error(res.error);
    appliedCoupon = res.coupon;
    couponDiscount =
      res.coupon.type === 'percent'
        ? Math.round((baseAmount * res.coupon.value) / 100)
        : Math.min(baseAmount, res.coupon.value);
  }

  let referralDiscount = 0;
  if (tenant.referredBy && !tenant.firstPaidDiscountUsed && baseAmount > 0) {
    referralDiscount = Math.round(((baseAmount - couponDiscount) * 10) / 100);
  }

  const taxableValue = Math.max(0, baseAmount - couponDiscount - referralDiscount);
  const isSameState =
    String(buyerState || '').trim().toLowerCase() === BILLING_CONFIG.state.toLowerCase();

  const cgst = isSameState ? Math.round(taxableValue * 0.09) : 0;
  const sgst = isSameState ? Math.round(taxableValue * 0.09) : 0;
  const igst = isSameState ? 0 : Math.round(taxableValue * 0.18);
  const total = taxableValue + cgst + sgst + igst;

  return {
    actionType,
    targetPlanName,
    baseAmount,
    couponDiscount,
    referralDiscount,
    appliedCoupon: appliedCoupon?.code || null,
    taxableValue,
    cgst,
    sgst,
    igst,
    total,
    isSameState,
  };
}

export function getFinancialYear(date = new Date()) {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0 = Jan, 3 = Apr
  const startYear = m >= 3 ? y : y - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

export function generateNextInvoiceNumber(date = new Date()) {
  const fy = getFinancialYear(date);
  const invoices = db.get('billing_invoices', []);
  const fyCount = invoices.filter((inv) => inv.financialYear === fy).length;
  const seq = String(fyCount + 1).padStart(4, '0');
  return {
    financialYear: fy,
    invoiceNumber: `${BILLING_CONFIG.invoicePrefix}/${fy}/${seq}`,
  };
}

export function numberToIndianWords(num) {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return 'Rupees Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x) =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`;

  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rem = n % 100;

  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ones[hundred]} Hundred`);
  if (rem) parts.push(twoDigits(rem));

  return `Rupees ${parts.join(' ')} Only`;
}

export function getBillingInvoices(tenantId = null) {
  const tid = tenantId || getActiveTenant()?.id;
  if (!tid) return [];
  return db.get('billing_invoices', []).filter((inv) => inv.tenantId === tid);
}

export function setTenantExpiryDaysFromNow(daysFromNow) {
  const session = getSession();
  if (!session?.tenantId) return null;
  const nextExpiry = new Date(Date.now() + daysFromNow * DAY_MS).toISOString();
  const updated = db.update('tenants', session.tenantId, {
    subscriptionExpiresAt: nextExpiry,
    trialEndsAt: null,
  });
  return updated;
}

export function toggleAutoRenew(enabled) {
  const session = getSession();
  if (!session?.tenantId) return null;
  return db.update('tenants', session.tenantId, { autoRenew: Boolean(enabled) });
}

export function runSubscriptionReminders(nowDate = new Date()) {
  const session = getSession();
  if (!session?.tenantId || session.portal !== 'filer') return [];
  const tenant = getTenantById(session.tenantId);
  if (!tenant) return [];

  const sub = getSubscriptionState(tenant, nowDate);
  const created = [];

  if (BILLING_CONFIG.reminderDays.includes(sub.daysLeft)) {
    const ntf = notificationService.add({
      type: sub.daysLeft <= 7 ? 'warning' : 'info',
      eventKey: 'subscription_expiry',
      dedupeKey: `sub_rem_${tenant.id}_${sub.daysLeft}`,
      title: `Subscription expires in ${sub.daysLeft} day${sub.daysLeft === 1 ? '' : 's'}`,
      message: `${tenant.firmName} (${tenant.plan} plan) expires on ${sub.expiresAt?.slice(0, 10)}.`,
      link: '/filer/billing',
    });
    if (ntf) {
      created.push(ntf);
      messagingService.sendMessage({
        channel: 'Email',
        recipient: session.email,
        templateId: 'subscription_expiry',
        variables: { clientName: session.name, firmName: tenant.firmName },
        skipPreferenceCheck: true,
      });
    }
  }

  if (sub.mode === 'Grace') {
    const ntf = notificationService.add({
      type: 'danger',
      eventKey: 'subscription_expiry',
      dedupeKey: `sub_grace_${tenant.id}`,
      title: 'Subscription Expired – Grace Period Active',
      message: `Renew within ${sub.graceDaysLeft} days to avoid read-only mode.`,
      link: '/filer/billing',
    });
    if (ntf) created.push(ntf);
  }

  return created;
}

export function triggerAutoRenew(simulateFailure = false) {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  const tenant = getTenantById(session.tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  if (simulateFailure) {
    const graceExpiry = new Date(Date.now() - 1 * DAY_MS).toISOString();
    db.update('tenants', tenant.id, { subscriptionExpiresAt: graceExpiry });
    notificationService.add({
      type: 'danger',
      title: 'UPI AutoPay Mandate Failed',
      message: 'Auto-renewal charge failed. Workspace entered 7-day grace period.',
      link: '/filer/billing',
    });
    auditService.log('autorenew_failed', 'Mock UPI AutoPay renewal failed; moved to grace period');
    return { success: false };
  }

  const base =
    tenant.subscriptionExpiresAt && new Date(tenant.subscriptionExpiresAt) > new Date()
      ? new Date(tenant.subscriptionExpiresAt).getTime()
      : Date.now();
  const nextExpiry = new Date(base + 365 * DAY_MS).toISOString();
  db.update('tenants', tenant.id, { subscriptionExpiresAt: nextExpiry, autoRenew: true });
  auditService.log('autorenew_success', `Auto-renewed ${tenant.plan} plan via UPI AutoPay`);
  notificationService.add({
    type: 'success',
    title: 'Subscription Auto-Renewed',
    message: `${tenant.plan} plan extended for 365 days via UPI AutoPay.`,
    link: '/filer/billing',
  });
  return { success: true, nextExpiry };
}
