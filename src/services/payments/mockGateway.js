import { BILLING_CONFIG } from '../../constants/billingConfig';
import * as auditService from '../auditService';
import {
  calculateCheckoutPrice,
  generateNextInvoiceNumber,
  getTenantById,
  numberToIndianWords,
} from '../billingService';
import * as db from '../db';
import * as messagingService from '../messagingService';
import * as notificationService from '../notificationService';
import { getAllPlans } from '../plans';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createOrder({
  tenantId,
  targetPlanName,
  actionType = 'upgrade',
  couponCode = '',
  buyerDetails = {},
}) {
  const tenant = getTenantById(tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  const pricing = calculateCheckoutPrice({
    tenant,
    targetPlanName,
    actionType,
    couponCode,
    buyerState: buyerDetails.state || tenant.state || BILLING_CONFIG.state,
  });

  const order = {
    id: db.generateId('ord'),
    tenantId,
    targetPlanName,
    actionType,
    pricing,
    buyerDetails: {
      firmName: buyerDetails.firmName || tenant.firmName,
      address: buyerDetails.address || tenant.address || '',
      state: buyerDetails.state || tenant.state || BILLING_CONFIG.state,
      gstin: (buyerDetails.gstin || tenant.gstin || '').toUpperCase(),
    },
    status: 'Created',
    paymentMethod: null,
    last4: null,
    createdAt: new Date().toISOString(),
  };

  const orders = db.get('billing_orders', []);
  db.set('billing_orders', [order, ...orders]);
  return order;
}

/**
 * Idempotent webhook handler: same eventId never extends subscription or creates a duplicate invoice.
 */
export function handlePaymentWebhook({
  eventId,
  orderId,
  status,
  method = 'UPI',
  last4 = '',
  paymentRef = null,
  invoiceDate = new Date(),
}) {
  const processed = db.get('processed_webhooks', []);
  if (processed.includes(eventId)) {
    return { idempotentSkip: true };
  }

  const orders = db.get('billing_orders', []);
  const order = orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');

  db.set('processed_webhooks', [...processed, eventId]);

  if (status === 'Failure') {
    const failedOrder = db.update('billing_orders', orderId, {
      status: 'Failed',
      paymentMethod: method,
      last4,
    });
    auditService.log('payment_failed', `Payment failed for order ${orderId} (${method})`);
    return { idempotentSkip: false, order: failedOrder, invoice: null };
  }

  const tenant = getTenantById(order.tenantId);
  const plans = getAllPlans();
  const targetPlan = plans[order.targetPlanName];
  const now = invoiceDate instanceof Date ? invoiceDate : new Date(invoiceDate);

  // Update subscription expiry
  let nextExpiry;
  if (order.actionType === 'upgrade' && tenant.plan !== 'Trial' && tenant.subscriptionExpiresAt && new Date(tenant.subscriptionExpiresAt) > now) {
    nextExpiry = tenant.subscriptionExpiresAt; // Upgrade keeps same expiry date
  } else {
    const baseMs =
      tenant.subscriptionExpiresAt && new Date(tenant.subscriptionExpiresAt) > now
        ? new Date(tenant.subscriptionExpiresAt).getTime()
        : now.getTime();
    nextExpiry = new Date(baseMs + 365 * DAY_MS).toISOString();
  }

  db.update('tenants', tenant.id, {
    plan: targetPlan.name,
    memberLimit: targetPlan.memberLimit,
    clientLimit: targetPlan.clientLimit === Infinity ? null : targetPlan.clientLimit,
    storageLimitBytes: targetPlan.storageLimitBytes,
    subscriptionExpiresAt: nextExpiry,
    trialEndsAt: null,
    state: order.buyerDetails.state,
    address: order.buyerDetails.address,
    gstin: order.buyerDetails.gstin,
    firstPaidDiscountUsed: tenant.firstPaidDiscountUsed || order.pricing.referralDiscount > 0,
  });

  // Referrer reward: +30 days on referee's first paid order
  if (tenant.referredBy && !tenant.firstPaidDiscountUsed) {
    const referrer = db
      .get('tenants', [])
      .find((t) => t.referralCode === tenant.referredBy);
    if (referrer) {
      const refBase =
        referrer.subscriptionExpiresAt && new Date(referrer.subscriptionExpiresAt) > now
          ? new Date(referrer.subscriptionExpiresAt).getTime()
          : now.getTime();
      db.update('tenants', referrer.id, {
        subscriptionExpiresAt: new Date(refBase + 30 * DAY_MS).toISOString(),
      });
    }
  }

  // Mark coupon usage
  if (order.pricing.appliedCoupon) {
    const coupons = db.get('coupons', []);
    db.set(
      'coupons',
      coupons.map((c) =>
        c.code === order.pricing.appliedCoupon
          ? {
              ...c,
              usedCount: c.usedCount + 1,
              usedByTenants: [...(c.usedByTenants || []), tenant.id],
            }
          : c
      )
    );
  }

  const paidOrder = db.update('billing_orders', orderId, {
    status: 'Paid',
    paymentMethod: method,
    last4,
  });

  // Generate sequential GST invoice
  const { financialYear, invoiceNumber } = generateNextInvoiceNumber(now);
  const invoice = {
    id: db.generateId('inv'),
    tenantId: tenant.id,
    orderId,
    invoiceNumber,
    financialYear,
    date: now.toISOString(),
    seller: {
      legalName: BILLING_CONFIG.legalName,
      gstin: BILLING_CONFIG.gstin,
      state: BILLING_CONFIG.state,
      address: BILLING_CONFIG.address,
      sacCode: BILLING_CONFIG.sacCode,
    },
    buyer: order.buyerDetails,
    planName: order.targetPlanName,
    actionType: order.actionType,
    pricing: order.pricing,
    totalInWords: numberToIndianWords(order.pricing.total),
    paymentMethod: method,
    last4,
    paymentRef: paymentRef || `PAY-${Date.now().toString().slice(-8)}`,
  };

  const invoices = db.get('billing_invoices', []);
  db.set('billing_invoices', [invoice, ...invoices]);

  auditService.log('payment_success', `Paid ₹${order.pricing.total} (${invoiceNumber})`);
  notificationService.add({
    type: 'success',
    title: 'Payment Successful',
    message: `Invoice ${invoiceNumber} generated for ₹${order.pricing.total.toLocaleString('en-IN')}.`,
    link: '/filer/billing',
    tenantId: tenant.id,
  });
  messagingService.sendMessage({
    channel: 'Email',
    recipient: 'billing@firm.in',
    templateId: 'payment_receipt',
    variables: {
      clientName: tenant.firmName,
      amount: `₹${order.pricing.total.toLocaleString('en-IN')}`,
      firmName: BILLING_CONFIG.legalName,
    },
    skipPreferenceCheck: true,
  });

  // Auto-move linked Trial CRM lead to Won on first successful payment
  const leads = db.get('crm_leads', []);
  const linkedIdx = leads.findIndex(
    (l) => l.wonTenantId === tenant.id && l.stage === 'Trial'
  );
  if (linkedIdx !== -1) {
    const prevLead = leads[linkedIdx];
    const nowIso = now.toISOString();
    leads[linkedIdx] = {
      ...prevLead,
      stage: 'Won',
      updatedAt: nowIso,
      timeline: [
        {
          id: db.generateId('ltl'),
          type: 'won',
          text: `First payment (${invoiceNumber}) succeeded — lead moved Trial → Won automatically.`,
          by: 'Billing System',
          at: nowIso,
        },
        ...(prevLead.timeline || []),
      ],
    };
    db.set('crm_leads', leads);
  }

  return { idempotentSkip: false, order: paidOrder, invoice };
}

export function createConversionInvoice({
  tenant,
  buyerDetails,
  planName,
  offerPrice,
  invoiceDate = new Date(),
}) {
  const now = invoiceDate instanceof Date ? invoiceDate : new Date(invoiceDate);
  const taxableValue = Math.max(0, Math.round(Number(offerPrice) || 0));
  const isSameState =
    String(buyerDetails?.state || '').trim().toLowerCase() === BILLING_CONFIG.state.toLowerCase();
  const cgst = isSameState ? Math.round(taxableValue * 0.09) : 0;
  const sgst = isSameState ? Math.round(taxableValue * 0.09) : 0;
  const igst = isSameState ? 0 : Math.round(taxableValue * 0.18);
  const total = taxableValue + cgst + sgst + igst;

  const pricing = {
    actionType: 'conversion',
    targetPlanName: planName,
    baseAmount: taxableValue,
    couponDiscount: 0,
    referralDiscount: 0,
    appliedCoupon: null,
    taxableValue,
    cgst,
    sgst,
    igst,
    total,
    isSameState,
  };

  const order = {
    id: db.generateId('ord'),
    tenantId: tenant.id,
    targetPlanName: planName,
    actionType: 'conversion',
    pricing,
    buyerDetails: {
      firmName: buyerDetails?.firmName || tenant.firmName,
      address: buyerDetails?.address || '',
      state: buyerDetails?.state || tenant.state || BILLING_CONFIG.state,
      gstin: String(buyerDetails?.gstin || '').toUpperCase(),
    },
    status: 'Paid',
    paymentMethod: 'Invoice / NEFT',
    last4: '',
    paidAt: now.toISOString(),
    createdAt: now.toISOString(),
  };

  const orders = db.get('billing_orders', []);
  db.set('billing_orders', [order, ...orders]);

  const { financialYear, invoiceNumber } = generateNextInvoiceNumber(now);
  const invoice = {
    id: db.generateId('inv'),
    tenantId: tenant.id,
    orderId: order.id,
    invoiceNumber,
    financialYear,
    date: now.toISOString(),
    seller: {
      legalName: BILLING_CONFIG.legalName,
      gstin: BILLING_CONFIG.gstin,
      state: BILLING_CONFIG.state,
      address: BILLING_CONFIG.address,
      sacCode: BILLING_CONFIG.sacCode,
    },
    buyer: order.buyerDetails,
    planName,
    actionType: 'conversion',
    pricing,
    totalInWords: numberToIndianWords(total),
    paymentMethod: 'Invoice / NEFT',
    last4: '',
    paymentRef: `CONV-${Date.now().toString().slice(-6)}`,
  };

  const invoices = db.get('billing_invoices', []);
  db.set('billing_invoices', [invoice, ...invoices]);
  return { order, invoice };
}

export async function processMockPayment({
  orderId,
  method = 'UPI',
  last4 = '',
  outcome = 'Success',
  pendingDelayMs = 10000,
}) {
  if (outcome === 'Pending') {
    await new Promise((r) => setTimeout(r, pendingDelayMs));
  }
  const eventId = `evt_${orderId}_${Date.now()}`;
  return handlePaymentWebhook({
    eventId,
    orderId,
    status: outcome === 'Failure' ? 'Failure' : 'Success',
    method,
    last4: last4 ? String(last4).slice(-4) : '',
  });
}
