import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as returnService from '../../../services/returnService';
import * as ticketService from '../../../services/support/ticketService';

export default function FilerSupportPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const tickets = useMemo(() => ticketService.getFilerTickets(), [tick]);
  const clients = useMemo(() => clientService.getClients(), []);
  const returns = useMemo(() => returnService.getReturns({}), []);

  const [form, setForm] = useState({
    category: 'Filing / ERI',
    priority: 'Medium',
    subject: '',
    description: '',
    linkedClientId: '',
    linkedReturnId: '',
  });
  const [files, setFiles] = useState([]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const created = await ticketService.createTicket({
        ...form,
        files,
      });
      setModalOpen(false);
      setForm({
        category: 'Filing / ERI',
        priority: 'Medium',
        subject: '',
        description: '',
        linkedClientId: '',
        linkedReturnId: '',
      });
      setFiles([]);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Ticket ${created.id} submitted` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Support Tickets"
        subtitle="Track firm support requests, reply with screenshots, and rate resolved tickets"
        actions={
          <div className="flex gap-2">
            <Link to={ROUTES.FILER.HELP}>
              <Button size="sm" variant="outline">
                Help Centre
              </Button>
            </Link>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Raise Ticket
            </Button>
          </div>
        }
      />

      <Card noPadding>
        <Table
          columns={[
            {
              key: 'id',
              label: 'Ticket',
              render: (t) => (
                <Link to={`/filer/support/${t.id}`} className="font-mono font-semibold text-primary hover:underline">
                  {t.id}
                </Link>
              ),
            },
            {
              key: 'subject',
              label: 'Subject',
              render: (t) => (
                <Link to={`/filer/support/${t.id}`} className="font-medium text-text hover:text-primary">
                  {t.subject}
                </Link>
              ),
            },
            { key: 'category', label: 'Category' },
            { key: 'priority', label: 'Priority' },
            {
              key: 'status',
              label: 'Status',
              render: (t) => (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
                  {t.status}
                </span>
              ),
            },
            {
              key: 'updatedAt',
              label: 'Last Update',
              render: (t) => <span className="font-mono text-xs text-muted">{t.updatedAt.slice(0, 16).replace('T', ' ')}</span>,
            },
          ]}
          data={tickets}
          emptyMessage="No support tickets raised yet."
        />
      </Card>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Raise Support Ticket" size="lg">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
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
            placeholder="Brief summary of the issue"
          />
          <div>
            <label className="mb-1 block font-medium text-text">Description</label>
            <textarea
              rows={4}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Include steps to reproduce, AY, or error code..."
              className="w-full rounded border border-border bg-surface p-2.5 text-xs text-text focus:border-primary focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Linked Client (Optional)"
              value={form.linkedClientId}
              onChange={(e) => setForm((p) => ({ ...p, linkedClientId: e.target.value }))}
              options={[{ value: '', label: 'None' }, ...clients.map((c) => ({ value: c.id, label: `${c.name} (${c.pan})` }))]}
            />
            <Select
              label="Linked Return (Optional)"
              value={form.linkedReturnId}
              onChange={(e) => setForm((p) => ({ ...p, linkedReturnId: e.target.value }))}
              options={[{ value: '', label: 'None' }, ...returns.map((r) => ({ value: r.id, label: `${r.itrForm} • ${r.ay}` }))]}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-text">Attachments (PDF, JPG, PNG, XLSX, CSV)</label>
            <input
              type="file"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="text-xs text-muted"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit Ticket</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
