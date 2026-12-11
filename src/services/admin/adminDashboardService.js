import { getSubscriptionState } from '../billingService';
import * as db from '../db';
import { getEriLogs } from '../eri/eriClient';
import { getPlanLimits } from '../plans';

export function getAdminDashboardData(ay = 'AY 2025-26', nowDate = new Date()) {
  const tenants = db.get('tenants', []);
  const returns = db.get('returns', []);
  const orders = db.get('billing_orders', []);
  const invoices = db.get('billing_invoices', []);
  const eriLogs = getEriLogs();

  let activePaid = 0;
  let onTrial = 0;
  let inGrace = 0;
  let expired = 0;
  let arr = 0;
  let renewalsDue30d = 0;
  let newSignupsThisMonth = 0;

  const currentYm = nowDate.toISOString().slice(0, 7);
  const planCounts = { Trial: 0, Solo: 0, Professional: 0, Enterprise: 0 };
  const expiringSoon = [];

  for (const t of tenants) {
    const sub = getSubscriptionState(t, nowDate);
    if (sub.mode === 'Trial') onTrial += 1;
    else if (sub.mode === 'Active') activePaid += 1;
    else if (sub.mode === 'Grace') inGrace += 1;
    else expired += 1;

    if (t.createdAt?.slice(0, 7) === currentYm) {
      newSignupsThisMonth += 1;
    }

    const lim = getPlanLimits(t.plan, t);
    if (sub.mode === 'Active' && t.plan !== 'Trial') {
      arr += lim.priceYearly || 0;
    }

    if (sub.daysLeft >= 0 && sub.daysLeft <= 30) {
      renewalsDue30d += 1;
      expiringSoon.push({
        id: t.id,
        firmName: t.firmName,
        plan: t.plan,
        daysLeft: sub.daysLeft,
        expiresAt: sub.expiresAt,
      });
    }

    planCounts[t.plan] = (planCounts[t.plan] || 0) + 1;
  }

  const mrr = Math.round(arr / 12);
  const returnsFiledCurrentAy = returns.filter(
    (r) => r.ay === ay && ['Filed', 'Verified', 'Processed'].includes(r.status)
  ).length;

  const totalEri = eriLogs.length;
  const okEri = eriLogs.filter((l) => l.status === 'SUCCESS').length;
  const eriSuccessRate = totalEri > 0 ? Math.round((okEri / totalEri) * 100) : 100;

  const failedPayments = orders.filter((o) => o.status === 'Failed').slice(0, 8);

  const accountsByPlan = Object.entries(planCounts).map(([plan, count]) => ({ plan, count }));
  const signupsPerWeek = [
    { week: 'W-3', signups: 0 },
    { week: 'W-2', signups: 1 },
    { week: 'W-1', signups: 1 },
    { week: 'This Wk', signups: newSignupsThisMonth },
  ];

  const monthlyRev = invoices.reduce((s, inv) => s + (inv.pricing?.total || 0), 0);
  const revenuePerMonth = [
    { month: 'M-2', revenue: 0 },
    { month: 'M-1', revenue: 0 },
    { month: 'Current', revenue: monthlyRev || mrr },
  ];

  return {
    kpis: {
      totalAccounts: tenants.length,
      activePaid,
      onTrial,
      inGrace,
      expired,
      newSignupsThisMonth,
      mrr,
      arr,
      renewalsDue30d,
      returnsFiledCurrentAy,
      eriSuccessRate,
    },
    charts: {
      signupsPerWeek,
      revenuePerMonth,
      accountsByPlan,
    },
    expiringSoon: expiringSoon.sort((a, b) => a.daysLeft - b.daysLeft),
    failedPayments,
  };
}
