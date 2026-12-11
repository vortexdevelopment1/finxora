import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';
import { getAllPlans } from '../plans';
import {
  getApprovalSettings,
  hasAdminPermission,
  requestApproval,
} from './staffRoleService';

function requirePerm(moduleName, action = 'View') {
  const session = getSession();
  if (!hasAdminPermission(session, moduleName, action)) {
    throw new Error(`Access denied: missing ${moduleName} (${action}) permission.`);
  }
  return session;
}

export function updateAdminPlan(planName, patch) {
  requirePerm('Plans & Pricing', 'Edit');
  const plans = getAllPlans();
  if (!plans[planName]) throw new Error('Plan not found.');

  const nextPlans = {
    ...plans,
    [planName]: {
      ...plans[planName],
      ...patch,
      features: {
        ...plans[planName].features,
        ...(patch.features || {}),
      },
    },
  };

  // Serialize Infinity as null so JSON.stringify preserves Enterprise unlimited clients
  const serializable = {};
  for (const [k, v] of Object.entries(nextPlans)) {
    serializable[k] = {
      ...v,
      clientLimit: v.clientLimit === Infinity ? null : v.clientLimit,
    };
  }

  db.set('plans', serializable);
  auditService.log('admin_plan_update', `Updated plan ${planName} (Price: ₹${nextPlans[planName].priceYearly})`);
  return nextPlans[planName];
}

export function getAdminCoupons() {
  requirePerm('Coupons', 'View');
  const coupons = db.get('coupons', []);
  const orders = db.get('billing_orders', []).filter((o) => o.status === 'Paid');

  return coupons.map((c) => {
    const matching = orders.filter(
      (o) => (o.pricing?.appliedCoupon || o.couponCode || '').toUpperCase() === c.code.toUpperCase()
    );
    const revenueDiscounted = matching.reduce(
      (sum, o) => sum + (Number(o.pricing?.couponDiscount) || 0),
      0
    );
    const timesUsed = Math.max(c.usedCount || 0, matching.length);
    const lastUsedAt = matching.length
      ? matching.map((o) => o.paidAt || o.createdAt).sort().slice(-1)[0]
      : null;

    return {
      ...c,
      stats: {
        timesUsed,
        revenueDiscounted,
        lastUsedAt,
      },
    };
  });
}

export function createAdminCoupon({
  code,
  type = 'percent',
  value = 10,
  validFrom,
  validTo,
  maxUses = 50,
  allowedPlans = ['Solo', 'Professional', 'Enterprise'],
}) {
  requirePerm('Coupons', 'Create');
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) throw new Error('Coupon code is required.');

  const coupons = db.get('coupons', []);
  if (coupons.some((c) => c.code === cleanCode)) {
    throw new Error('Coupon code already exists.');
  }

  const numVal = Number(value) || 0;
  const needsApproval = type === 'percent' && numVal > 30 && getApprovalSettings().requireApproval;

  const newCoupon = {
    code: cleanCode,
    type,
    value: numVal,
    validFrom: validFrom || new Date().toISOString().slice(0, 10),
    validTo: validTo || '2028-12-31',
    maxUses: Number(maxUses) || 50,
    usedCount: 0,
    usedByTenants: [],
    allowedPlans,
    active: !needsApproval,
    pendingApproval: needsApproval,
  };

  db.set('coupons', [newCoupon, ...coupons]);
  auditService.log('admin_coupon_create', `Created coupon ${cleanCode} (${numVal}${type === 'percent' ? '%' : ' INR'})`);

  if (needsApproval) {
    const req = requestApproval({
      action: 'Approve Coupon > 30%',
      targetSummary: `${cleanCode} (${numVal}% off)`,
      reason: `High-discount coupon (${numVal}%) requires second-user approval.`,
      payload: { couponCode: cleanCode },
    });
    return { coupon: newCoupon, pendingApproval: true, request: req };
  }

  return { coupon: newCoupon, pendingApproval: false };
}

export function getAllOrdersAndInvoices() {
  requirePerm('Subscriptions & Payments', 'View');
  const orders = db.get('billing_orders', []);
  const invoices = db.get('billing_invoices', []);
  const invByOrder = Object.fromEntries(invoices.map((i) => [i.orderId, i]));

  return orders.map((o) => ({
    ...o,
    invoice: invByOrder[o.id] || null,
  }));
}

export function issueRefund(orderId, reason = 'Customer refund request') {
  requirePerm('Subscriptions & Payments', 'Approve');
  const order = db.get('billing_orders', []).find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (order.status !== 'Paid') throw new Error('Only Paid orders can be refunded.');

  if (getApprovalSettings().requireApproval) {
    const req = requestApproval({
      action: 'Issue Refund',
      targetSummary: `Order ${order.id} (₹${order.pricing?.total || 0})`,
      reason,
      payload: { orderId },
    });
    return { pendingApproval: true, request: req };
  }

  const updated = db.update('billing_orders', orderId, {
    status: 'Refunded',
    refundedAt: new Date().toISOString(),
  });
  auditService.log('admin_refund_issued', `Issued refund for order ${orderId}`);
  return { pendingApproval: false, order: updated };
}
