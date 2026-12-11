import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as leadService from '../../../services/crm/leadService';
import * as db from '../../../services/db';
import * as clock from '../../../utils/clock';

function ProgressCell({ actual, target, proRated, below50, isCurrency = false }) {
  const pct = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
  return (
    <div className="space-y-1 text-xs">
      <div className="flex justify-between font-mono text-[11px]">
        <span className={below50 ? 'font-semibold text-danger' : 'text-text'}>
          {isCurrency ? `₹${actual.toLocaleString('en-IN')}` : actual} /{' '}
          {isCurrency ? `₹${target.toLocaleString('en-IN')}` : target}
        </span>
        <span className={below50 ? 'text-danger' : 'text-muted'}>
          {pct}% (pro-rated {isCurrency ? `₹${proRated.toLocaleString('en-IN')}` : proRated})
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
        <div
          className={`h-full ${below50 ? 'bg-danger' : 'bg-primary'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function AdminLeadReportsPage() {
  const { addToast } = useToast();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [executiveId, setExecutiveId] = useState('');
  const [source, setSource] = useState('');
  const [region, setRegion] = useState('');
  const [month, setMonth] = useState(() => clock.nowIso().slice(0, 7));

  const execs = useMemo(
    () =>
      db
        .get('users', [])
        .filter((u) => u.portal === 'admin' && (u.adminRoles || []).includes('role_sales_exec')),
    []
  );

  const report = useMemo(
    () =>
      leadService.getCrmReports({
        dateFrom,
        dateTo,
        executiveId,
        source,
        region,
        month,
      }),
    [dateFrom, dateTo, executiveId, source, region, month]
  );

  const handleExport = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.bySource), 'BySource');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byCampaignUtm), 'ByCampaignUTM');
    if (!report.marketingOnly) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.funnel.rows), 'Funnel');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byStage), 'ByStage');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byExecutive), 'ByExecutive');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.lostReasons), 'LostReasons');
    }
    XLSX.writeFile(wb, 'finxora-crm-reports.xlsx');
    addToast({ type: 'success', title: 'CRM reports exported to Excel' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={report.marketingOnly ? 'Marketing Lead-Source & Campaign Report' : 'CRM Sales & Funnel Reports'}
        subtitle={
          report.marketingOnly
            ? 'Lead volume, conversion %, and won revenue by source and UTM campaign'
            : 'Funnel conversion, targets vs actuals, follow-up adherence, and source attribution'
        }
        actions={
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </Button>
        }
      />

      <Card>
        <div className="grid gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block font-medium">From Date</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2" />
          </div>
          <div>
            <label className="mb-1 block font-medium">To Date</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2" />
          </div>
          <div>
            <label className="mb-1 block font-medium">Source</label>
            <select value={source} onChange={(e) => setSource(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2">
              <option value="">All Sources</option>
              {leadService.LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Region</label>
            <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2">
              <option value="">All Regions</option>
              {leadService.LEAD_REGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          {!report.marketingOnly && (
            <>
              <div>
                <label className="mb-1 block font-medium">Executive</label>
                <select value={executiveId} onChange={(e) => setExecutiveId(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2">
                  <option value="">All Executives</option>
                  {execs.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium">Target Month</label>
                <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-full rounded border border-border bg-surface px-2" />
              </div>
            </>
          )}
        </div>
      </Card>

      {!report.marketingOnly && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface p-3.5">
              <p className="text-[11px] text-muted">Overall Lead-to-Won %</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary">{report.funnel.overallConversionPct}%</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3.5">
              <p className="text-[11px] text-muted">Follow-Ups Due Today</p>
              <p className="mt-1 font-mono text-xl font-bold">{report.followUps.dueTodayCount}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3.5">
              <p className="text-[11px] text-muted">Overdue Follow-Ups</p>
              <p className="mt-1 font-mono text-xl font-bold text-danger">{report.followUps.overdueCount}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3.5">
              <p className="text-[11px] text-muted">Activities This Week</p>
              <p className="mt-1 font-mono text-xl font-bold text-success">{report.followUps.completedThisWeek}</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Sales Funnel (Stage-to-Stage Conversion)" noPadding>
              <Table
                columns={[
                  { key: 'stage', label: 'Stage' },
                  { key: 'count', label: 'Count', align: 'right' },
                  { key: 'conversionPct', label: 'Conversion %', align: 'right', render: (r) => `${r.conversionPct}%` },
                ]}
                data={report.funnel.rows}
              />
            </Card>

            <Card title="Revenue Won by Month (₹)">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.revenueByMonth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="var(--theme-primary)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card title={`Targets vs Actuals (${month} • Day ${report.daysPassed}/${report.daysInMonth})`} noPadding>
            <Table
              columns={[
                { key: 'name', label: 'Executive' },
                {
                  key: 'contacted',
                  label: 'Contacted',
                  render: (r) => (
                    <ProgressCell
                      actual={r.actual.leadsContacted}
                      target={r.target.leadsContacted}
                      proRated={r.proRated.leadsContacted}
                      below50={r.below50.leadsContacted}
                    />
                  ),
                },
                {
                  key: 'demos',
                  label: 'Demos',
                  render: (r) => (
                    <ProgressCell
                      actual={r.actual.demosDone}
                      target={r.target.demosDone}
                      proRated={r.proRated.demosDone}
                      below50={r.below50.demosDone}
                    />
                  ),
                },
                {
                  key: 'won',
                  label: 'Deals Won',
                  render: (r) => (
                    <ProgressCell
                      actual={r.actual.dealsWon}
                      target={r.target.dealsWon}
                      proRated={r.proRated.dealsWon}
                      below50={r.below50.dealsWon}
                    />
                  ),
                },
                {
                  key: 'rev',
                  label: 'Revenue Won',
                  render: (r) => (
                    <ProgressCell
                      actual={r.actual.revenueWon}
                      target={r.target.revenueWon}
                      proRated={r.proRated.revenueWon}
                      below50={r.below50.revenueWon}
                      isCurrency
                    />
                  ),
                },
              ]}
              data={report.targetsVsActuals}
            />
          </Card>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="By Stage" noPadding>
              <Table
                columns={[
                  { key: 'stage', label: 'Stage' },
                  { key: 'count', label: 'Count', align: 'right' },
                  { key: 'pct', label: '%', align: 'right', render: (r) => `${r.pct}%` },
                ]}
                data={report.byStage}
              />
            </Card>
            <Card title="By Executive" noPadding>
              <Table
                columns={[
                  { key: 'name', label: 'Executive' },
                  { key: 'count', label: 'Leads', align: 'right' },
                  { key: 'won', label: 'Won', align: 'right' },
                  { key: 'pct', label: '%', align: 'right', render: (r) => `${r.pct}%` },
                ]}
                data={report.byExecutive}
              />
            </Card>
            <Card title="Lost Reasons & Overdue" noPadding>
              <Table
                columns={[
                  { key: 'reason', label: 'Lost Reason' },
                  { key: 'count', label: 'Count', align: 'right' },
                ]}
                data={report.lostReasons}
                emptyMessage="No lost leads in filter."
              />
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Leads & Revenue by Source" noPadding>
          <Table
            columns={[
              { key: 'source', label: 'Source' },
              { key: 'leads', label: 'Leads', align: 'right' },
              { key: 'won', label: 'Won', align: 'right' },
              { key: 'conversionPct', label: 'Conv %', align: 'right', render: (r) => `${r.conversionPct}%` },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => <Amount value={r.revenue} /> },
            ]}
            data={report.bySource}
          />
        </Card>

        <Card title="Campaign & UTM Attribution" noPadding>
          <Table
            columns={[
              { key: 'campaign', label: 'Campaign' },
              { key: 'utmSource', label: 'UTM Source' },
              { key: 'leads', label: 'Leads', align: 'right' },
              { key: 'won', label: 'Won', align: 'right' },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => <Amount value={r.revenue} /> },
            ]}
            data={report.byCampaignUtm}
          />
        </Card>
      </div>
    </div>
  );
}
