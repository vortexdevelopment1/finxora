import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Plus, RefreshCw, Send } from 'lucide-react';
import Can from '../../../components/common/Can';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import StatusBadge from '../../../components/ui/StatusBadge';
import Table from '../../../components/ui/Table';
import { ROUTES } from '../../../constants/routes';
import { useApp } from '../../../contexts/AppContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as filingService from '../../../services/filingService';
import { getPlanLimits } from '../../../services/plans';
import * as returnService from '../../../services/returnService';
import * as teamService from '../../../services/teamService';
import StartReturnModal from './StartReturnModal';

const STATUS_LIST = ['Draft', 'In Review', 'Approved', 'Filed', 'Verified', 'Processed', 'Defective'];

export default function ReturnsPage() {
  const navigate = useNavigate();
  const { assessmentYear } = useApp();
  const { tenant } = useAuth();
  const { addToast } = useToast();
  const canBulkFile = getPlanLimits(tenant?.plan, tenant).features.bulkFiling;

  const [statusFilter, setStatusFilter] = useState('');
  const [formFilter, setFormFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [startOpen, setStartOpen] = useState(false);

  const clients = useMemo(() => clientService.getClients(), []);
  const members = useMemo(() => teamService.getTeamMembers(), []);
  const returnsForAy = useMemo(
    () => returnService.getReturns({ ay: assessmentYear }),
    [assessmentYear, refreshTick]
  );

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [clients]);

  const memberMap = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.id] = m.name;
    });
    return map;
  }, [members]);

  const statusCounts = useMemo(() => {
    const counts = {};
    STATUS_LIST.forEach((s) => {
      counts[s] = returnsForAy.filter((r) => r.status === s).length;
    });
    return counts;
  }, [returnsForAy]);

  const filedNotVerified = useMemo(() => {
    return returnsForAy
      .filter((r) => r.status === 'Filed')
      .map((r) => ({ ...r, daysLeft: filingService.getVerificationDaysLeft(r) ?? 30 }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [returnsForAy]);

  const filtered = useMemo(
    () =>
      returnsForAy.filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (formFilter && r.itrForm !== formFilter) return false;
        if (memberFilter && r.preparedBy !== memberFilter) return false;
        return true;
      }),
    [returnsForAy, statusFilter, formFilter, memberFilter]
  );

  const handleFileSelected = () => {
    const approvedIds = selectedIds.filter((id) => {
      const r = returnsForAy.find((x) => x.id === id);
      return r?.status === 'Approved';
    });
    if (approvedIds.length === 0) {
      addToast({ type: 'warning', title: 'Select Approved returns to file' });
      return;
    }
    filingService.enqueueReturns(approvedIds);
    navigate(ROUTES.FILER.FILING_QUEUE);
  };

  const handleRefreshAll = async () => {
    const targets = returnsForAy.filter((r) => r.status === 'Verified');
    if (targets.length === 0) {
      addToast({ type: 'info', title: 'No Verified returns awaiting CPC status' });
      return;
    }
    setRefreshingAll(true);
    let done = 0;
    for (const r of targets) {
      try {
        await filingService.refreshReturnStatus(r.id);
        done += 1;
      } catch {
        // continue refreshing remaining
      }
    }
    setRefreshingAll(false);
    setRefreshTick((t) => t + 1);
    addToast({ type: 'success', title: `Refreshed ${done} of ${targets.length} returns` });
  };

  const columns = [
    {
      key: 'select',
      label: '',
      render: (r) =>
        r.status === 'Approved' ? (
          <input
            type="checkbox"
            aria-label={`Select ${clientMap[r.clientId]?.name}`}
            checked={selectedIds.includes(r.id)}
            onChange={() =>
              setSelectedIds((prev) =>
                prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
              )
            }
            className="accent-primary"
          />
        ) : null,
    },
    {
      key: 'client',
      label: 'Client',
      sortable: true,
      sortValue: (r) => clientMap[r.clientId]?.name || '',
      render: (r) => (
        <Link to={`/filer/returns/${r.id}`} className="font-medium text-primary hover:underline">
          {clientMap[r.clientId]?.name || 'Unknown'}
        </Link>
      ),
    },
    {
      key: 'pan',
      label: 'PAN',
      render: (r) => <PAN value={clientMap[r.clientId]?.pan} />,
    },
    { key: 'ay', label: 'AY' },
    {
      key: 'itrForm',
      label: 'Form',
      sortable: true,
      render: (r) => <span className="font-mono text-xs font-medium">{r.itrForm}</span>,
    },
    { key: 'returnType', label: 'Type' },
    {
      key: 'regime',
      label: 'Regime',
      render: (r) => <span className="uppercase text-xs text-muted">{r.regime}</span>,
    },
    {
      key: 'netPayableOrRefund',
      label: 'Payable / (Refund)',
      align: 'right',
      render: (r) => {
        const sum = returnService.computeReturnTaxSummary(r);
        const val = sum?.netPayableOrRefund ?? 0;
        return (
          <Amount
            value={val}
            className={val > 0 ? 'text-danger' : val < 0 ? 'text-success' : ''}
          />
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) => {
        const days = filingService.getVerificationDaysLeft(r);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={r.status} />
            {r.status === 'Filed' && days !== null && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  days <= 5 ? 'bg-danger/12 text-danger' : 'bg-warning/12 text-warning'
                }`}
              >
                Verify within {Math.max(0, days)}d
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'preparedBy',
      label: 'Prepared By',
      render: (r) => memberMap[r.preparedBy] || '—',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Income Tax Returns"
        subtitle={`Prepare, review, file, and track returns for ${assessmentYear}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" loading={refreshingAll} onClick={handleRefreshAll}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh All
            </Button>
            <Link to={ROUTES.FILER.FILING_QUEUE}>
              <Button size="sm" variant="outline">
                Filing Queue
              </Button>
            </Link>
            <Can permission="returns.file">
              {selectedIds.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canBulkFile}
                  title={!canBulkFile ? 'Upgrade to Professional for Bulk Filing' : undefined}
                  onClick={handleFileSelected}
                >
                  <Send className="h-3.5 w-3.5" />
                  {canBulkFile ? `File Selected (${selectedIds.length})` : 'Bulk Filing (Upgrade)'}
                </Button>
              )}
            </Can>
            <Button size="sm" onClick={() => setStartOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Start Return
            </Button>
          </div>
        }
      />

      {/* Status Count Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('')}
          className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
            statusFilter === ''
              ? 'border-primary bg-primary-soft text-primary'
              : 'border-border bg-surface text-muted hover:text-text'
          }`}
        >
          All ({returnsForAy.length})
        </button>
        {STATUS_LIST.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(statusFilter === st ? '' : st)}
            className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
              statusFilter === st
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border bg-surface text-muted hover:text-text'
            }`}
          >
            {st} · {statusCounts[st]}
          </button>
        ))}
      </div>

      {/* Filed, Not Verified Alert Section */}
      {filedNotVerified.length > 0 && (
        <Card
          title="Filed, Not Verified (30-Day Window)"
          subtitle="Sorted by fewest days remaining to e-verify"
        >
          <div className="flex flex-wrap gap-2">
            {filedNotVerified.map((r) => (
              <Link
                key={r.id}
                to={`/filer/returns/${r.id}`}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
                  r.daysLeft <= 5
                    ? 'border-danger/40 bg-danger/10 text-danger'
                    : 'border-border bg-bg text-text hover:bg-primary-soft/50'
                }`}
              >
                {r.daysLeft <= 5 && <AlertTriangle className="h-3.5 w-3.5" />}
                <span className="font-medium">{clientMap[r.clientId]?.name}</span>
                <span className="font-mono text-[11px]">({r.itrForm})</span>
                <span className="font-semibold">
                  {Math.max(0, r.daysLeft)}d left
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            aria-label="Filter by ITR form"
            value={formFilter}
            onChange={(e) => setFormFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All ITR Forms</option>
            {returnService.ITR_FORMS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by preparer"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All Preparers</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end text-xs text-muted">
            Showing {filtered.length} returns for {assessmentYear}
          </div>
        </div>
      </Card>

      <Card noPadding>
        <Table
          columns={columns}
          data={filtered}
          emptyMessage={`No returns found for ${assessmentYear}. Click "Start Return" to create one.`}
        />
      </Card>

      <StartReturnModal isOpen={startOpen} onClose={() => setStartOpen(false)} />
    </div>
  );
}
