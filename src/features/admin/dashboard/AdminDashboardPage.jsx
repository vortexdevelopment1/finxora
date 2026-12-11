import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import { ROUTES } from '../../../constants/routes';
import { useApp } from '../../../contexts/AppContext';
import { getAdminDashboardData } from '../../../services/admin/adminDashboardService';
import { getCrmDashboardKpis } from '../../../services/crm/leadService';
import { getSupportReports } from '../../../services/support/ticketService';

export default function AdminDashboardPage() {
  const { assessmentYear } = useApp();
  const data = useMemo(() => getAdminDashboardData(assessmentYear), [assessmentYear]);
  const supportReport = useMemo(() => getSupportReports(), []);
  const crmKpis = useMemo(() => getCrmDashboardKpis(), []);

  const kpiCards = [
    { label: 'Total Filer Accounts', value: data.kpis.totalAccounts },
    { label: 'Active Paid', value: data.kpis.activePaid },
    { label: 'On Trial', value: data.kpis.onTrial },
    { label: 'In Grace', value: data.kpis.inGrace },
    { label: 'Expired', value: data.kpis.expired },
    { label: 'New Signups (Mo)', value: data.kpis.newSignupsThisMonth },
    { label: 'MRR', value: <Amount value={data.kpis.mrr} /> },
    { label: 'ARR', value: <Amount value={data.kpis.arr} /> },
    { label: 'Renewals (30d)', value: data.kpis.renewalsDue30d },
    { label: `Filed (${assessmentYear})`, value: data.kpis.returnsFiledCurrentAy },
    { label: 'ERI Success Rate', value: `${data.kpis.eriSuccessRate}%` },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enreta Super Admin Dashboard"
        subtitle={`Platform health, subscriptions, and ERI telemetry (${assessmentYear})`}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="rounded-lg border border-border bg-surface p-3.5 shadow-[var(--shadow-xs)]"
          >
            <p className="text-[11px] font-medium text-muted">{k.label}</p>
            <p className="mt-1 font-mono text-xl font-bold text-text">{k.value}</p>
          </div>
        ))}
      </div>

      <AdminCan module="Tickets" action="View">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Support Open Tickets', value: supportReport.kpis.open },
            { label: 'Support Overdue SLAs', value: supportReport.kpis.overdue },
            { label: 'Support FR SLA %', value: `${supportReport.kpis.frCompliance}%` },
            { label: 'Support Avg CSAT', value: `${supportReport.kpis.avgCsat || '—'} / 5` },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-lg border border-primary/25 bg-primary-soft/30 p-3.5"
            >
              <p className="text-[11px] font-medium text-primary">{k.label}</p>
              <p className="mt-1 font-mono text-xl font-bold text-text">{k.value}</p>
            </div>
          ))}
        </div>
      </AdminCan>

      <AdminCan module="Leads" action="View">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'New Leads (Mo)', value: crmKpis.newThisMonth, to: ROUTES.ADMIN.LEADS },
            { label: 'Demos (Wk)', value: crmKpis.demosThisWeek, to: `${ROUTES.ADMIN.LEADS}?stage=Demo%20Scheduled` },
            { label: 'Won (Mo)', value: crmKpis.wonThisMonth, to: `${ROUTES.ADMIN.LEADS}?stage=Won` },
            { label: 'Revenue Won (Mo)', value: <Amount value={crmKpis.revenueWonThisMonth} />, to: `${ROUTES.ADMIN.LEADS}?stage=Won` },
            { label: 'Lead Conv %', value: `${crmKpis.overallConversionPct}%`, to: ROUTES.ADMIN.LEADS_REPORTS },
            { label: 'Overdue Follow-ups', value: crmKpis.overdueFollowUps, to: `${ROUTES.ADMIN.LEADS}?overdue=1` },
          ].map((k) => (
            <Link
              key={k.label}
              to={k.to}
              className="rounded-lg border border-border bg-surface p-3.5 transition hover:border-primary"
            >
              <p className="text-[11px] font-medium text-muted">{k.label}</p>
              <p className="mt-1 font-mono text-xl font-bold text-text">{k.value}</p>
            </Link>
          ))}
        </div>
      </AdminCan>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Sign-ups per Week">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.signupsPerWeek}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="signups" fill="var(--theme-primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Revenue per Month (₹)">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.revenuePerMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="var(--theme-accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Accounts by Plan">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.accountsByPlan}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="plan" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--theme-processed)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Subscriptions Expiring Soon (≤ 30 Days)">
          {data.expiringSoon.length === 0 ? (
            <p className="text-xs text-muted">No accounts expiring in the next 30 days.</p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {data.expiringSoon.map((t) => (
                <li key={t.id} className="flex justify-between py-2">
                  <span className="font-medium text-text">
                    {t.firmName} ({t.plan})
                  </span>
                  <span className="font-mono text-warning">{t.daysLeft}d left</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Failed Payments">
          {data.failedPayments.length === 0 ? (
            <p className="text-xs text-muted">No failed payment orders recorded.</p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {data.failedPayments.map((o) => (
                <li key={o.id} className="flex justify-between py-2">
                  <span>
                    {o.buyerDetails?.firmName} ({o.targetPlanName})
                  </span>
                  <Amount value={o.pricing?.total || 0} className="text-danger" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
