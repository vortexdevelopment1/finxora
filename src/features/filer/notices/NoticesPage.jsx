import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useApp } from '../../../contexts/AppContext';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as noticeService from '../../../services/noticeService';
import * as teamService from '../../../services/teamService';

export default function NoticesPage() {
  const { assessmentYear } = useApp();
  const { addToast } = useToast();

  const [statusFilter, setStatusFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [fetchingAll, setFetchingAll] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const clients = useMemo(() => clientService.getClients(), []);
  const members = useMemo(() => teamService.getTeamMembers(), []);
  const cMap = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);
  const mMap = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.name])), [members]);

  const notices = useMemo(
    () =>
      noticeService.getNotices({
        status: statusFilter || undefined,
        section: sectionFilter || undefined,
      }),
    [statusFilter, sectionFilter, tick]
  );

  const [newNotice, setNewNotice] = useState(() => ({
    clientId: clients[0]?.id || '',
    ay: assessmentYear,
    section: noticeService.NOTICE_SECTIONS[0],
    din: '',
    dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    summary: '',
  }));

  const handleFetchAll = async () => {
    setFetchingAll(true);
    let totalNew = 0;
    for (const c of clients.slice(0, 5)) {
      try {
        const res = await noticeService.fetchPortalNoticesForClient(c.id, assessmentYear);
        totalNew += res.length;
      } catch {
        // continue
      }
    }
    setFetchingAll(false);
    setTick((t) => t + 1);
    addToast({ type: 'success', title: `Portal fetch complete (${totalNew} new notices)` });
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    noticeService.createNotice({ ...newNotice, source: 'Manual upload' });
    setAddOpen(false);
    setTick((t) => t + 1);
    addToast({ type: 'success', title: 'Notice recorded' });
  };

  const columns = [
    {
      key: 'client',
      label: 'Client',
      sortable: true,
      sortValue: (n) => cMap[n.clientId]?.name || '',
      render: (n) => (
        <Link to={`/filer/notices/${n.id}`} className="font-medium text-primary hover:underline">
          {cMap[n.clientId]?.name || 'Unknown'}
        </Link>
      ),
    },
    { key: 'pan', label: 'PAN', render: (n) => <PAN value={cMap[n.clientId]?.pan} /> },
    { key: 'section', label: 'Section', sortable: true },
    { key: 'ay', label: 'AY' },
    {
      key: 'issueDate',
      label: 'Issue Date',
      render: (n) => <span className="font-mono text-xs text-muted">{n.issueDate}</span>,
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      sortable: true,
      render: (n) => {
        const days = noticeService.getNoticeDaysLeft(n.dueDate);
        const isDone = ['Response filed', 'Closed'].includes(n.status);
        const isOverdue = !isDone && days !== null && days < 0;
        const isUrgent = !isDone && days !== null && days >= 0 && days <= 7;
        return (
          <div className="flex items-center gap-1.5">
            <span className={`font-mono text-xs ${isOverdue || isUrgent ? 'text-danger font-semibold' : 'text-text'}`}>
              {n.dueDate}
            </span>
            {isOverdue && (
              <span className="rounded bg-danger/12 px-1.5 py-0.5 text-[10px] font-semibold text-danger">
                Overdue
              </span>
            )}
          </div>
        );
      },
    },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'assignedTo', label: 'Assigned To', render: (n) => mMap[n.assignedTo] || '—' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notice Register"
        subtitle="Track Income Tax notices, due dates, and responses"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" loading={fetchingAll} onClick={handleFetchAll}>
              <RefreshCw className="h-3.5 w-3.5" />
              Fetch from Portal
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Notice
            </Button>
          </div>
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Sections</option>
            {noticeService.NOTICE_SECTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Statuses</option>
            {noticeService.NOTICE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-end text-xs text-muted">
            Showing {notices.length} notices
          </div>
        </div>
      </Card>

      <Card noPadding>
        <Table columns={columns} data={notices} />
      </Card>

      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Add Notice Manually">
        <form onSubmit={handleAddSubmit} className="space-y-3">
          <Select
            label="Client"
            value={newNotice.clientId}
            onChange={(e) => setNewNotice((p) => ({ ...p, clientId: e.target.value }))}
            options={clients.map((c) => ({ value: c.id, label: `${c.name} (${c.pan})` }))}
          />
          <Select
            label="Section / Type"
            value={newNotice.section}
            onChange={(e) => setNewNotice((p) => ({ ...p, section: e.target.value }))}
            options={noticeService.NOTICE_SECTIONS}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="DIN / Reference No"
              value={newNotice.din}
              onChange={(e) => setNewNotice((p) => ({ ...p, din: e.target.value }))}
              placeholder="Auto-generated if blank"
            />
            <Input
              label="Response Due Date"
              type="date"
              value={newNotice.dueDate}
              onChange={(e) => setNewNotice((p) => ({ ...p, dueDate: e.target.value }))}
            />
          </div>
          <textarea
            rows={2}
            value={newNotice.summary}
            onChange={(e) => setNewNotice((p) => ({ ...p, summary: e.target.value }))}
            placeholder="Notice details..."
            className="w-full rounded border border-border bg-bg p-2.5 text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Notice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
