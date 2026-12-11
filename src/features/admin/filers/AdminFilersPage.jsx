import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, CheckCircle2, Search } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as adminFilerService from '../../../services/admin/adminFilerService';

export default function AdminFilersPage() {
  const { addToast } = useToast();
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tick, setTick] = useState(0);

  const tenants = useMemo(
    () =>
      adminFilerService.getAllFilerTenants({
        search,
        plan: planFilter,
        status: statusFilter,
      }),
    [search, planFilter, statusFilter, tick]
  );

  const handleToggleSuspend = (tenant) => {
    try {
      const updated = adminFilerService.toggleTenantSuspended(tenant.id);
      setTick((t) => t + 1);
      addToast({
        type: updated.suspended ? 'warning' : 'success',
        title: updated.suspended ? `Suspended ${tenant.firmName}` : `Reactivated ${tenant.firmName}`,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Action Failed', message: err.message });
    }
  };

  const columns = [
    {
      key: 'firmName',
      label: 'CA Firm',
      sortable: true,
      render: (t) => (
        <Link to={`/admin/filers/${t.id}`} className="font-medium text-primary hover:underline">
          {t.firmName}
        </Link>
      ),
    },
    { key: 'pan', label: 'PAN', render: (t) => <PAN value={t.pan} /> },
    { key: 'plan', label: 'Plan', sortable: true },
    {
      key: 'subMode',
      label: 'Status',
      render: (t) => {
        const cls =
          t.subMode === 'Suspended' || t.subMode === 'ReadOnly'
            ? 'bg-danger/12 text-danger'
            : t.subMode === 'Grace'
              ? 'bg-warning/12 text-warning'
              : 'bg-success/12 text-success';
        return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{t.subMode}</span>;
      },
    },
    {
      key: 'usage',
      label: 'Members / Clients',
      render: (t) => (
        <span className="font-mono text-xs text-muted">
          {t.usage.membersCount}/{t.usage.memberLimit} • {t.usage.clientsCount}/
          {t.usage.clientLimit === Infinity ? '∞' : t.usage.clientLimit}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (t) => (
        <AdminCan module="Filer Accounts" action="Edit">
          <Button size="sm" variant="ghost" onClick={() => handleToggleSuspend(t)}>
            {t.suspended ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                Reactivate
              </>
            ) : (
              <>
                <Ban className="h-3.5 w-3.5 text-danger" />
                Suspend
              </>
            )}
          </Button>
        </AdminCan>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Filer Accounts"
        subtitle="Manage CA firm tenants, subscriptions, overrides, and support access"
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search firm or PAN..."
              className="h-9 w-full rounded border border-border bg-bg pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Plans</option>
            {['Trial', 'Solo', 'Professional', 'Enterprise'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded border border-border bg-bg px-2.5 text-xs"
          >
            <option value="">All Statuses</option>
            {['Active', 'Trial', 'Grace', 'ReadOnly', 'Suspended'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card noPadding>
        <Table columns={columns} data={tenants} />
      </Card>
    </div>
  );
}
