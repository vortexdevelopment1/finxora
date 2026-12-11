import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Mail, MessageCircle, Plus, Settings } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import Tabs from '../../../components/ui/Tabs';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as db from '../../../services/db';
import * as ticketService from '../../../services/support/ticketService';

function SlaPill({ label, metric }) {
  const cls =
    metric.state === 'red'
      ? 'bg-danger/12 text-danger'
      : metric.state === 'amber'
        ? 'bg-warning/15 text-warning'
        : metric.state === 'met'
          ? 'bg-success/12 text-success'
          : 'bg-primary-soft text-primary';
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${cls}`}>
      {label}: {metric.paused ? 'Paused' : metric.met ? 'Met' : `${metric.pct}%`}
    </span>
  );
}

export default function AdminTicketsPage() {
  const { addToast } = useToast();
  const [view, setView] = useState('all');
  const [team, setTeam] = useState('');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const tenants = useMemo(() => db.get('tenants', []), []);
  const tickets = useMemo(
    () => ticketService.getAdminTickets({ view, team, search }),
    [view, team, search, tick]
  );

  const [form, setForm] = useState({
    tenantId: tenants[0]?.id || '',
    category: 'Filing / ERI',
    priority: 'Medium',
    subject: '',
    description: '',
  });

  const handleSimulate = async (channel) => {
    try {
      const created = await ticketService.simulateInboundTicket(channel);
      setTick((t) => t + 1);
      addToast({ type: 'info', title: `Simulated ${channel} Ticket ${created.id}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleCreateStaffTicket = async (e) => {
    e.preventDefault();
    try {
      const created = await ticketService.createTicket({ ...form, source: 'Staff' });
      setCreateOpen(false);
      setForm((p) => ({ ...p, subject: '', description: '' }));
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Created ${created.id} (Staff)` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Support Helpdesk & Tickets"
        subtitle="Multi-channel ticket queue with SLA timers, auto-assignment, and escalations"
        actions={
          <div className="flex flex-wrap gap-2">
            <AdminCan module="Tickets" action="Create">
              <Button size="sm" variant="outline" onClick={() => handleSimulate('Email')}>
                <Mail className="h-3.5 w-3.5" />
                Simulate Email
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleSimulate('WhatsApp')}>
                <MessageCircle className="h-3.5 w-3.5" />
                Simulate WhatsApp
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create Ticket
              </Button>
            </AdminCan>
            <Link to={ROUTES.ADMIN.TICKETS_REPORTS}>
              <Button size="sm" variant="outline">
                <BarChart3 className="h-3.5 w-3.5" />
                Reports
              </Button>
            </Link>
            <Link to={ROUTES.ADMIN.TICKETS_SETTINGS}>
              <Button size="sm" variant="outline">
                <Settings className="h-3.5 w-3.5" />
                SLA & Rules
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'all', label: 'All' },
            { id: 'unassigned', label: 'Unassigned' },
            { id: 'mine', label: 'My Tickets' },
            { id: 'at_risk', label: 'At Risk' },
            { id: 'overdue', label: 'Overdue' },
          ]}
          activeTab={view}
          onChange={setView}
        />

        <div className="flex items-center gap-2">
          <select
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="h-9 rounded border border-border bg-surface px-2.5 text-xs"
          >
            <option value="">All Teams</option>
            {ticketService.SUPPORT_TEAMS.map((tm) => (
              <option key={tm} value={tm}>
                Team: {tm}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Search ID, firm, subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-52 rounded border border-border bg-surface px-3 text-xs"
          />
        </div>
      </div>

      <Card noPadding>
        <Table
          columns={[
            {
              key: 'id',
              label: 'ID',
              render: (t) => (
                <Link to={`/admin/tickets/${t.id}`} className="font-mono font-semibold text-primary hover:underline">
                  {t.id}
                </Link>
              ),
            },
            { key: 'firmName', label: 'Firm' },
            {
              key: 'subject',
              label: 'Subject',
              render: (t) => (
                <Link to={`/admin/tickets/${t.id}`} className="font-medium text-text hover:text-primary">
                  {t.subject}
                </Link>
              ),
            },
            { key: 'category', label: 'Category' },
            { key: 'priority', label: 'Priority' },
            { key: 'status', label: 'Status' },
            {
              key: 'assignedToName',
              label: 'Assignee',
              render: (t) => t.assignedToName || <span className="text-muted">Unassigned</span>,
            },
            {
              key: 'sla',
              label: 'SLA (FR / Res)',
              render: (t) => (
                <div className="flex flex-col gap-1">
                  <SlaPill label="FR" metric={t.sla.firstResponse} />
                  <SlaPill label="Res" metric={t.sla.resolution} />
                </div>
              ),
            },
            { key: 'source', label: 'Source' },
            {
              key: 'createdAt',
              label: 'Created',
              render: (t) => <span className="font-mono text-[11px] text-muted">{t.createdAt.slice(0, 10)}</span>,
            },
          ]}
          data={tickets}
          emptyMessage="No tickets in this view."
        />
      </Card>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Ticket on Behalf of Filer" size="md">
        <form onSubmit={handleCreateStaffTicket} className="space-y-3 text-xs">
          <Select
            label="Filer Firm"
            value={form.tenantId}
            onChange={(e) => setForm((p) => ({ ...p, tenantId: e.target.value }))}
            options={tenants.map((t) => ({ value: t.id, label: t.firmName }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              options={ticketService.TICKET_CATEGORIES}
            />
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
              options={ticketService.TICKET_PRIORITIES}
            />
          </div>
          <Input
            label="Subject"
            required
            value={form.subject}
            onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
          />
          <div>
            <label className="mb-1 block font-medium text-text">Description</label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded border border-border bg-surface p-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create (Source: Staff)</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
