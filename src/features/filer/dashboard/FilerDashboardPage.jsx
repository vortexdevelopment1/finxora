import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CalendarClock, IndianRupee } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import { ROUTES } from '../../../constants/routes';
import { useApp } from '../../../contexts/AppContext';
import { getDashboardData } from '../../../services/dashboardService';

export default function FilerDashboardPage() {
  const navigate = useNavigate();
  const { assessmentYear } = useApp();
  const data = useMemo(() => getDashboardData(assessmentYear), [assessmentYear]);

  if (!data) return null;

  const kpis = [
    { label: 'Total Clients', value: data.counts.totalClients, to: ROUTES.FILER.CLIENTS },
    { label: 'Draft', value: data.counts.Draft, to: `${ROUTES.FILER.RETURNS}?status=Draft` },
    { label: 'In Review', value: data.counts['In Review'], to: `${ROUTES.FILER.RETURNS}?status=In+Review` },
    { label: 'Approved', value: data.counts.Approved, to: `${ROUTES.FILER.RETURNS}?status=Approved` },
    { label: 'Filed', value: data.counts.Filed, to: `${ROUTES.FILER.RETURNS}?status=Filed` },
    { label: 'Verified', value: data.counts.Verified, to: `${ROUTES.FILER.RETURNS}?status=Verified` },
    { label: 'Processed', value: data.counts.Processed, to: `${ROUTES.FILER.RETURNS}?status=Processed` },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Practice Dashboard"
        subtitle={`${assessmentYear} • ${data.isMyWork ? 'My work (Staff scope)' : 'Firm-wide overview'}`}
        actions={
          data.isMyWork ? (
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
              My work
            </span>
          ) : null
        }
      />

      {/* Top Row KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => navigate(k.to)}
            className="rounded-lg border border-border bg-surface p-3.5 text-left shadow-[var(--shadow-xs)] transition-colors hover:border-primary/50 hover:bg-primary-soft/30 cursor-pointer"
          >
            <p className="text-[11px] font-medium text-muted">{k.label}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-text">{k.value}</p>
          </button>
        ))}
      </div>

      {/* Needs Attention + Due Dates + Refunds */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card
          title="Needs Attention"
          subtitle="Urgent verifications, sent-back returns, and CPC/ERI issues"
          className="lg:col-span-5"
        >
          {data.attention.length === 0 ? (
            <p className="text-xs text-muted">No urgent items right now.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.attention.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.link}
                    className={`flex items-start gap-2.5 rounded-md border p-2.5 transition-colors ${
                      item.severity === 'danger'
                        ? 'border-danger/35 bg-danger/10 text-danger hover:bg-danger/15'
                        : 'border-warning/35 bg-warning/10 text-warning hover:bg-warning/15'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold">{item.title}</p>
                      <p className="truncate opacity-85">{item.subtitle}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Upcoming Due Dates (Next 60 Days)"
          subtitle="Statutory deadlines (pending verification)"
          className="lg:col-span-4"
        >
          {data.upcomingDueDates.length === 0 ? (
            <p className="text-xs text-muted">No statutory due dates in the next 60 days.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {data.upcomingDueDates.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-bg/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <p className="font-medium text-text">{d.title}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {d.date} • {d.ay}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      d.daysLeft <= 7 ? 'bg-danger/12 text-danger' : 'bg-primary-soft text-primary'
                    }`}
                  >
                    {d.daysLeft}d
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Refunds & Demands" className="lg:col-span-3">
          <div className="space-y-3 text-xs">
            <div className="rounded-md border border-border bg-bg/60 p-3">
              <p className="flex items-center gap-1 text-muted">
                <IndianRupee className="h-3.5 w-3.5 text-success" />
                Total Refunds Issued ({data.refundsAndDemands.refundCount})
              </p>
              <p className="mt-1 text-lg font-bold text-success">
                <Amount value={data.refundsAndDemands.totalRefundIssued} className="text-success" />
              </p>
            </div>
            <div className="flex justify-between rounded-md border border-border bg-bg/60 px-3 py-2">
              <span className="text-muted">Failed Refunds</span>
              <span className="font-mono font-semibold text-danger">
                {data.refundsAndDemands.failedRefundCount}
              </span>
            </div>
            <div className="flex justify-between rounded-md border border-border bg-bg/60 px-3 py-2">
              <span className="text-muted">Total Demand Raised</span>
              <Amount value={data.refundsAndDemands.totalDemand} className="font-semibold text-warning" />
            </div>
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Returns Filed / Week (12 Weeks)">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.weeklyFilings}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="filed" fill="var(--theme-primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Regime Split (Old vs New)">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.regimeSplit}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--theme-accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Returns by ITR Form">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.byItrForm}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="form" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--theme-processed)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Activity + M9 Placeholders */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card title="Recent Firm Activity" className="lg:col-span-6">
          {data.recentActivity.length === 0 ? (
            <p className="text-xs text-muted">No recent activity logged.</p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {data.recentActivity.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 py-2">
                  <div>
                    <span className="font-medium text-text">{a.userName}</span>{' '}
                    <span className="text-muted">({a.action})</span>
                    <p className="text-muted">{a.details}</p>
                  </div>
                  <span className="font-mono text-[10px] text-muted shrink-0">
                    {new Date(a.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Open Notices" className="lg:col-span-3">
          {data.openNotices.length === 0 ? (
            <p className="text-xs text-muted">No open notices.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.openNotices.map((n) => (
                <li key={n.id} className="rounded border border-border bg-bg/60 p-2">
                  <Link to={`/filer/notices/${n.id}`} className="font-medium text-primary hover:underline">
                    {n.clientName} – {n.section}
                  </Link>
                  <p className="font-mono text-[11px] text-muted">
                    Due: {n.dueDate}{' '}
                    {n.daysLeft !== null && n.daysLeft < 0 && (
                      <span className="text-danger font-semibold">(Overdue)</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={data.isMyWork ? 'My Tasks' : 'Team Tasks'} className="lg:col-span-3">
          {data.openTasks.length === 0 ? (
            <p className="text-xs text-muted">No open tasks.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.openTasks.map((t) => (
                <li key={t.id} className="rounded border border-border bg-bg/60 p-2">
                  <Link to={ROUTES.FILER.TASKS} className="font-medium text-text hover:text-primary">
                    {t.title}
                  </Link>
                  <p className="font-mono text-[11px] text-muted">
                    {t.status} • Due {t.dueDate}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
