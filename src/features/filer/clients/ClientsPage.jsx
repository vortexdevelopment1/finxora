import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import StatusBadge from '../../../components/ui/StatusBadge';
import Table from '../../../components/ui/Table';
import { useApp } from '../../../contexts/AppContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { usePermission } from '../../../hooks/usePermission';
import * as clientService from '../../../services/clientService';
import * as teamService from '../../../services/teamService';
import BulkUploadModal from './BulkUploadModal';
import ClientFormModal from './ClientFormModal';

const PAGE_SIZE = 25;

export default function ClientsPage() {
  const { assessmentYear } = useApp();
  const { session } = useAuth();
  const { addToast } = useToast();
  const canDelete = usePermission('clients.delete');

  const [clients, setClients] = useState(() => clientService.getClients());
  const [usage, setUsage] = useState(() => clientService.getClientUsage());
  const [members] = useState(() => teamService.getTeamMembers());

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [returnStatusFilter, setReturnStatusFilter] = useState('');
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkMemberId, setBulkMemberId] = useState('');
  const [bulkGroupName, setBulkGroupName] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const reload = useCallback(() => {
    setClients(clientService.getClients());
    setUsage(clientService.getClientUsage());
  }, []);

  const memberMap = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.id] = m.name;
    });
    return map;
  }, [members]);

  const groups = useMemo(
    () => Array.from(new Set(clients.map((c) => c.group).filter(Boolean))).sort(),
    [clients]
  );

  const getCurrentYearStatus = useCallback(
    (client) => {
      const entry = client.returnHistory?.find((r) => r.assessmentYear === assessmentYear);
      return entry?.status || 'Not started';
    },
    [assessmentYear]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q) && !c.pan.toLowerCase().includes(q)) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      if (groupFilter && c.group !== groupFilter) return false;
      if (assignedToMe && c.assignedTo !== session?.userId) return false;
      if (!assignedToMe && assignedFilter && c.assignedTo !== assignedFilter) return false;
      if (returnStatusFilter && getCurrentYearStatus(c) !== returnStatusFilter) return false;
      return true;
    });
  }, [
    clients,
    search,
    statusFilter,
    groupFilter,
    assignedToMe,
    assignedFilter,
    returnStatusFilter,
    session?.userId,
    getCurrentYearStatus,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSelectAll = (checked) => {
    setSelectedIds(checked ? paginated.map((c) => c.id) : []);
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkAssign = () => {
    if (!bulkMemberId || selectedIds.length === 0) return;
    clientService.bulkAssign(selectedIds, bulkMemberId);
    addToast({ type: 'success', title: `Assigned ${selectedIds.length} clients` });
    setSelectedIds([]);
    reload();
  };

  const handleBulkGroup = () => {
    if (!bulkGroupName.trim() || selectedIds.length === 0) return;
    clientService.bulkAddToGroup(selectedIds, bulkGroupName);
    addToast({ type: 'success', title: `Updated group for ${selectedIds.length} clients` });
    setSelectedIds([]);
    setBulkGroupName('');
    reload();
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    try {
      clientService.deleteClient(deleteTarget.id);
      addToast({ type: 'info', title: `Deleted ${deleteTarget.name}` });
      setDeleteTarget(null);
      reload();
    } catch (err) {
      addToast({ type: 'danger', title: 'Delete Failed', message: err.message });
    }
  };

  const columns = [
    {
      key: 'select',
      label: (
        <input
          type="checkbox"
          aria-label="Select all visible clients"
          checked={paginated.length > 0 && paginated.every((c) => selectedIds.includes(c.id))}
          onChange={(e) => toggleSelectAll(e.target.checked)}
          className="accent-primary"
        />
      ),
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          checked={selectedIds.includes(row.id)}
          onChange={() => toggleSelectOne(row.id)}
          className="accent-primary"
        />
      ),
    },
    {
      key: 'name',
      label: 'Client Name',
      sortable: true,
      render: (row) => (
        <Link
          to={`/filer/clients/${row.id}`}
          className="font-medium text-primary hover:underline"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: 'pan',
      label: 'PAN',
      sortable: true,
      render: (row) => <PAN value={row.pan} />,
    },
    { key: 'status', label: 'Status', sortable: true },
    {
      key: 'group',
      label: 'Group',
      sortable: true,
      render: (row) => row.group || <span className="text-muted">—</span>,
    },
    {
      key: 'assignedTo',
      label: 'Assigned To',
      sortable: true,
      sortValue: (row) => memberMap[row.assignedTo] || '',
      render: (row) => memberMap[row.assignedTo] || 'Unassigned',
    },
    {
      key: 'returnStatus',
      label: `${assessmentYear} Status`,
      sortable: true,
      sortValue: (row) => getCurrentYearStatus(row),
      render: (row) => {
        const st = getCurrentYearStatus(row);
        return st === 'Not started' ? (
          <span className="text-xs text-muted">Not started</span>
        ) : (
          <StatusBadge status={st} />
        );
      },
    },
    {
      key: 'updatedAt',
      label: 'Updated',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-muted">
          {new Date(row.updatedAt).toLocaleDateString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setEditingClient(row);
              setFormModalOpen(true);
            }}
            aria-label={`Edit ${row.name}`}
            className="rounded p-1 text-muted hover:bg-primary-soft hover:text-text cursor-pointer"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              aria-label={`Delete ${row.name}`}
              className="rounded p-1 text-muted hover:bg-danger/10 hover:text-danger cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Client Master"
        subtitle={`Manage PAN profiles, bank accounts, and portal credentials for ${assessmentYear}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-xs font-medium text-text">
              {usage.count} / {usage.limit} clients
            </span>
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Bulk Upload
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingClient(null);
                setFormModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Client
            </Button>
          </div>
        }
      />

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or PAN..."
              className="h-9 w-full rounded-md border border-border bg-bg pl-9 pr-3 text-xs text-text focus:border-primary focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by entity status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All Statuses</option>
            {clientService.CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by group"
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All Groups</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assigned member"
            value={assignedFilter}
            disabled={assignedToMe}
            onChange={(e) => {
              setAssignedFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none disabled:opacity-50"
          >
            <option value="">All Members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by return status"
            value={returnStatusFilter}
            onChange={(e) => {
              setReturnStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All Return Statuses</option>
            {['Not started', 'Draft', 'In Review', 'Approved', 'Filed', 'Verified', 'Processed', 'Defective'].map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              )
            )}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 text-text cursor-pointer">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(e) => {
                setAssignedToMe(e.target.checked);
                setPage(1);
              }}
              className="accent-primary"
            />
            <span>Assigned to me</span>
          </label>
          <span className="text-muted">
            Showing {paginated.length} of {filtered.length} clients
          </span>
        </div>
      </Card>

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary-soft px-4 py-2.5 text-xs">
          <span className="font-medium text-primary">{selectedIds.length} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkMemberId}
              onChange={(e) => setBulkMemberId(e.target.value)}
              className="h-8 rounded border border-border bg-surface px-2 text-xs"
            >
              <option value="">Assign to member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={handleBulkAssign}>
              Assign
            </Button>

            <input
              type="text"
              value={bulkGroupName}
              onChange={(e) => setBulkGroupName(e.target.value)}
              placeholder="Group name..."
              className="h-8 rounded border border-border bg-surface px-2 text-xs"
            />
            <Button size="sm" variant="outline" onClick={handleBulkGroup}>
              Set Group
            </Button>
          </div>
        </div>
      )}

      {/* Client Table */}
      <Card noPadding>
        <Table columns={columns} data={paginated} maxHeight="560px" />
        <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted">
          <span>
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <ClientFormModal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        client={editingClient}
        members={members}
        onSaved={reload}
      />

      <BulkUploadModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onImported={reload}
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Client"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete}>
              Delete Client
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">
          Are you sure you want to delete <strong>{deleteTarget?.name}</strong> (
          <span className="font-mono">{deleteTarget?.pan}</span>)? This action is logged in the
          firm&apos;s audit trail.
        </p>
      </Modal>
    </div>
  );
}
