import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as auditService from '../../../services/auditService';
import * as db from '../../../services/db';

export default function AdminAuditLogPage() {
  const { addToast } = useToast();
  const [actorType, setActorType] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  const tenants = useMemo(() => db.get('tenants', []), []);
  const logs = useMemo(
    () =>
      auditService.getPlatformAuditLogs({
        actorType,
        tenantId,
        action: actionFilter,
        dateFrom,
        dateTo,
        search,
      }),
    [actorType, tenantId, actionFilter, dateFrom, dateTo, search]
  );

  const uniqueActions = useMemo(() => {
    const all = auditService.getPlatformAuditLogs({});
    return Array.from(new Set(all.map((l) => l.action))).sort();
  }, []);

  const tenantMap = useMemo(
    () => Object.fromEntries(tenants.map((t) => [t.id, t.firmName])),
    [tenants]
  );

  const handleExport = () => {
    const rows = logs.map((l) => ({
      Timestamp: l.timestamp,
      ActorType: l.actorType || (l.tenantId ? 'filer' : 'admin'),
      Actor: `${l.userName} (${l.userEmail})`,
      Role: l.userRole,
      Tenant: l.tenantId ? tenantMap[l.tenantId] || l.tenantId : 'Platform',
      Action: l.action,
      Entity: l.entity || '',
      BeforeAfter: l.beforeAfter || '',
      Details: l.details,
      IP: l.ip,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PlatformAuditLog');
    XLSX.writeFile(wb, 'finxora-platform-audit-log.xlsx');
    addToast({ type: 'success', title: `Exported ${rows.length} audit entries` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform Audit Trail"
        subtitle="Append-only immutable audit log across all Admin staff, tenants, and system events"
        actions={
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </Button>
        }
      />

      <Card>
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-6">
          <Input
            label="Search"
            placeholder="User, details, entity..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div>
            <label className="mb-1 block font-medium text-text">Actor Type</label>
            <select
              value={actorType}
              onChange={(e) => setActorType(e.target.value)}
              className="h-9 w-full rounded border border-border bg-surface px-2 text-xs"
            >
              <option value="">All Actors</option>
              <option value="admin">Admin Staff</option>
              <option value="filer">Filer Users</option>
              <option value="system">System</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-text">Tenant</label>
            <select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="h-9 w-full rounded border border-border bg-surface px-2 text-xs"
            >
              <option value="">All Tenants</option>
              <option value="__platform__">Platform-level Only</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.firmName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-text">Action</label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-9 w-full rounded border border-border bg-surface px-2 text-xs"
            >
              <option value="">All Actions</option>
              {uniqueActions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="From Date"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            label="To Date"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </Card>

      <Card noPadding>
        <Table
          columns={[
            {
              key: 'timestamp',
              label: 'Time',
              render: (l) => (
                <span className="font-mono text-[11px] text-muted">
                  {l.timestamp.slice(0, 19).replace('T', ' ')}
                </span>
              ),
            },
            {
              key: 'actor',
              label: 'Actor',
              render: (l) => (
                <div>
                  <div className="font-medium text-text">{l.userName}</div>
                  <div className="text-[11px] text-muted">{l.userRole}</div>
                </div>
              ),
            },
            {
              key: 'tenantId',
              label: 'Tenant',
              render: (l) => (
                <span className="text-xs">
                  {l.tenantId ? tenantMap[l.tenantId] || l.tenantId : 'Platform'}
                </span>
              ),
            },
            {
              key: 'action',
              label: 'Action',
              render: (l) => <span className="font-mono text-xs text-primary">{l.action}</span>,
            },
            {
              key: 'entity',
              label: 'Entity / Change',
              render: (l) => (
                <div className="text-xs">
                  {l.entity && <div className="font-medium text-text">{l.entity}</div>}
                  {l.beforeAfter && <div className="font-mono text-[11px] text-muted">{l.beforeAfter}</div>}
                  <div>{l.details}</div>
                </div>
              ),
            },
            {
              key: 'ip',
              label: 'IP',
              render: (l) => <span className="font-mono text-[11px] text-muted">{l.ip}</span>,
            },
          ]}
          data={logs.slice(0, 200)}
          emptyMessage="No audit entries match your filters."
        />
      </Card>
    </div>
  );
}
