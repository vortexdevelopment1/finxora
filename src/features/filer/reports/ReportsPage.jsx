import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import StatusBadge from '../../../components/ui/StatusBadge';
import Table from '../../../components/ui/Table';
import Tabs from '../../../components/ui/Tabs';
import { ROLES } from '../../../constants/permissions';
import { useApp } from '../../../contexts/AppContext';
import { useAuth } from '../../../contexts/AuthContext';
import { getPlanLimits } from '../../../services/plans';
import * as reportService from '../../../services/reportService';
import * as returnService from '../../../services/returnService';
import * as teamService from '../../../services/teamService';

export default function ReportsPage() {
  const { assessmentYear, assessmentYears } = useApp();
  const { session, tenant } = useAuth();
  const isStaff = session?.role === ROLES.STAFF;
  const canExport = getPlanLimits(tenant?.plan, tenant).features.reportExports;

  const [tab, setTab] = useState('filing');
  const [ay, setAy] = useState(assessmentYear);
  const [memberId, setMemberId] = useState('');
  const [itrForm, setItrForm] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const members = useMemo(() => teamService.getTeamMembers(), []);
  const filters = useMemo(
    () => ({ ay, memberId, itrForm, status, dateFrom, dateTo }),
    [ay, memberId, itrForm, status, dateFrom, dateTo]
  );

  const filingReport = useMemo(() => reportService.getYearWiseFilingReport(filters), [filters]);
  const refundReport = useMemo(() => reportService.getRefundDemandReport(filters), [filters]);
  const teamReport = useMemo(() => reportService.getTeamProductivityReport(filters), [filters]);
  const pendingReport = useMemo(() => reportService.getPendingVerificationReport(filters), [filters]);
  const noticesReport = useMemo(() => reportService.getNoticesReport(filters), [filters]);

  const activeConfig = useMemo(() => {
    if (tab === 'filing') {
      return {
        title: 'Year-wise Filing Report',
        rows: filingReport.rows,
        columns: [
          { key: 'client', label: 'Client', sortable: true },
          { key: 'pan', label: 'PAN', render: (r) => <PAN value={r.pan} /> },
          { key: 'ay', label: 'AY' },
          { key: 'itrForm', label: 'Form' },
          { key: 'regime', label: 'Regime' },
          { key: 'taxableIncome', label: 'Taxable Income', align: 'right', render: (r) => <Amount value={r.taxableIncome} /> },
          { key: 'taxLiability', label: 'Tax Liability', align: 'right', render: (r) => <Amount value={r.taxLiability} /> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'preparedBy', label: 'Prepared By' },
        ],
        totalsText: `Total Taxable: ₹${filingReport.totals.taxableIncome.toLocaleString('en-IN')} | Total Tax: ₹${filingReport.totals.taxLiability.toLocaleString('en-IN')}`,
      };
    }
    if (tab === 'refund') {
      return {
        title: 'Refund & Demand Report',
        rows: refundReport.rows,
        columns: [
          { key: 'client', label: 'Client' },
          { key: 'pan', label: 'PAN', render: (r) => <PAN value={r.pan} /> },
          { key: 'ay', label: 'AY' },
          { key: 'outcome', label: 'CPC Outcome' },
          { key: 'refundAmount', label: 'Refund', align: 'right', render: (r) => <Amount value={r.refundAmount} /> },
          { key: 'demandAmount', label: 'Demand', align: 'right', render: (r) => <Amount value={r.demandAmount} /> },
        ],
        totalsText: `Total Refunds: ₹${refundReport.totals.refundAmount.toLocaleString('en-IN')} | Total Demand: ₹${refundReport.totals.demandAmount.toLocaleString('en-IN')}`,
      };
    }
    if (tab === 'productivity') {
      return {
        title: 'Team Productivity Report',
        rows: teamReport.rows,
        columns: [
          { key: 'member', label: 'Member' },
          { key: 'role', label: 'Role' },
          { key: 'prepared', label: 'Prepared', align: 'right' },
          { key: 'reviewed', label: 'Reviewed', align: 'right' },
          { key: 'filed', label: 'Filed', align: 'right' },
          { key: 'avgDaysDraftToFiled', label: 'Avg Days (Draft → Filed)', align: 'right' },
        ],
        totalsText: `Prepared: ${teamReport.totals.prepared} | Reviewed: ${teamReport.totals.reviewed} | Filed: ${teamReport.totals.filed}`,
      };
    }
    if (tab === 'notices') {
      return {
        title: 'Notices Report',
        rows: noticesReport.rows,
        columns: [
          { key: 'client', label: 'Client' },
          { key: 'pan', label: 'PAN', render: (r) => <PAN value={r.pan} /> },
          { key: 'section', label: 'Section' },
          { key: 'ay', label: 'AY' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'overdue', label: 'Overdue' },
          { key: 'status', label: 'Status' },
          { key: 'assignedTo', label: 'Assigned To' },
        ],
        totalsText: `Total Notices: ${noticesReport.totals.total} | Overdue: ${noticesReport.totals.overdueCount}`,
      };
    }
    return {
      title: 'Pending E-Verification Report',
      rows: pendingReport.rows,
      columns: [
        { key: 'client', label: 'Client' },
        { key: 'pan', label: 'PAN', render: (r) => <PAN value={r.pan} /> },
        { key: 'ay', label: 'AY' },
        { key: 'itrForm', label: 'Form' },
        { key: 'ackNumber', label: 'Ack Number', render: (r) => <span className="font-mono text-xs">{r.ackNumber}</span> },
        { key: 'daysLeft', label: 'Days Left', align: 'right' },
      ],
      totalsText: `Total Pending Verification: ${pendingReport.totals.count}`,
    };
  }, [tab, filingReport, refundReport, teamReport, pendingReport, noticesReport]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Practice Reports"
        subtitle={isStaff ? 'My work reports (Staff scope)' : 'Firm-wide compliance & productivity reports'}
        actions={
          tab !== 'notices' && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!canExport}
                title={!canExport ? 'Upgrade plan to export reports' : undefined}
                onClick={() =>
                  reportService.exportReportToExcel(
                    `finxora-${tab}-${ay.replace(/\s+/g, '-')}`,
                    activeConfig.columns,
                    activeConfig.rows
                  )
                }
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export Excel
              </Button>
              <Button
                size="sm"
                disabled={!canExport}
                title={!canExport ? 'Upgrade plan to export reports' : undefined}
                onClick={() =>
                  reportService.exportReportToPdf({
                    title: activeConfig.title,
                    firmName: session?.firmName || 'Finxora',
                    columns: activeConfig.columns,
                    rows: activeConfig.rows,
                  })
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export PDF
              </Button>
            </div>
          )
        }
      />

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'filing', label: 'Year-wise Filing', count: filingReport.rows.length },
          { id: 'refund', label: 'Refund & Demand', count: refundReport.rows.length },
          { id: 'productivity', label: 'Team Productivity', count: teamReport.rows.length },
          { id: 'pending', label: 'Pending Verification', count: pendingReport.rows.length },
          { id: 'notices', label: 'Notices', count: noticesReport.rows.length },
        ]}
      />

      <>
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <select
                value={ay}
                onChange={(e) => setAy(e.target.value)}
                className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
              >
                <option value="">All AYs</option>
                {assessmentYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              {!isStaff && (
                <select
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
                >
                  <option value="">All Members</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={itrForm}
                onChange={(e) => setItrForm(e.target.value)}
                className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
              >
                <option value="">All Forms</option>
                {returnService.ITR_FORMS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
              >
                <option value="">All Statuses</option>
                {['Draft', 'In Review', 'Approved', 'Filed', 'Verified', 'Processed', 'Defective'].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  )
                )}
              </select>

              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
                aria-label="Date from"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs"
                aria-label="Date to"
              />
            </div>
          </Card>

          <Card
            noPadding
            footer={
              <div className="flex justify-between font-mono text-xs font-semibold text-text">
                <span>Rows: {activeConfig.rows.length}</span>
                <span>{activeConfig.totalsText}</span>
              </div>
            }
          >
            <Table columns={activeConfig.columns} data={activeConfig.rows} />
          </Card>
        </>
    </div>
  );
}
