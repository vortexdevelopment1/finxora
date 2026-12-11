import { useMemo } from 'react';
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
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as ticketService from '../../../services/support/ticketService';

export default function AdminTicketReportsPage() {
  const { addToast } = useToast();
  const report = useMemo(() => ticketService.getSupportReports(), []);

  const handleExport = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.agentPerformance), 'AgentPerformance');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.topCategories), 'Categories');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.csatRatings), 'CSAT');
    XLSX.writeFile(wb, 'finxora-support-reports.xlsx');
    addToast({ type: 'success', title: 'Support report exported to Excel' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Support SLA & CSAT Reports"
        subtitle="Open backlog, SLA compliance, agent performance, and customer satisfaction"
        actions={
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total Tickets', value: report.kpis.total },
          { label: 'Open Tickets', value: report.kpis.open },
          { label: 'Overdue (Breached)', value: report.kpis.overdue },
          { label: 'First Response SLA', value: `${report.kpis.frCompliance}%` },
          { label: 'Resolution SLA', value: `${report.kpis.resCompliance}%` },
          { label: 'Avg CSAT', value: `${report.kpis.avgCsat || '—'} / 5` },
        ].map((k) => (
          <div key={k.label} className="rounded-lg border border-border bg-surface p-3.5">
            <p className="text-[11px] text-muted">{k.label}</p>
            <p className="mt-1 font-mono text-xl font-bold text-text">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Tickets by Category">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.topCategories}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-border)" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: 'var(--theme-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--theme-muted)' }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--theme-primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Recent CSAT Ratings" noPadding>
          <Table
            columns={[
              { key: 'ticketId', label: 'Ticket', render: (r) => <span className="font-mono">{r.ticketId}</span> },
              { key: 'firmName', label: 'Firm' },
              { key: 'rating', label: 'Stars', render: (r) => `${r.rating} ★` },
              { key: 'comment', label: 'Comment' },
            ]}
            data={report.csatRatings}
            emptyMessage="No CSAT ratings yet."
          />
        </Card>
      </div>

      <Card title="Agent Performance" noPadding>
        <Table
          columns={[
            { key: 'name', label: 'Agent' },
            { key: 'team', label: 'Team' },
            { key: 'assigned', label: 'Assigned', align: 'right' },
            { key: 'resolved', label: 'Resolved', align: 'right' },
            { key: 'avgFirstResponseHrs', label: 'Avg FR (hrs)', align: 'right' },
            { key: 'avgResolutionHrs', label: 'Avg Res (hrs)', align: 'right' },
            { key: 'avgCsat', label: 'Avg CSAT', align: 'right' },
          ]}
          data={report.agentPerformance}
        />
      </Card>
    </div>
  );
}
