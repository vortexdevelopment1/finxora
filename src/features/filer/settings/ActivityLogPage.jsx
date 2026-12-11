import { useState } from 'react';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import * as auditService from '../../../services/auditService';

export default function ActivityLogPage() {
  const [logs] = useState(() => auditService.getAuditLogs());

  const columns = [
    {
      key: 'timestamp',
      label: 'Timestamp',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-muted">
          {new Date(row.timestamp).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'userName',
      label: 'User',
      sortable: true,
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-text">{row.userName}</p>
          <p className="text-xs text-muted">{row.userRole}</p>
        </div>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      sortable: true,
      render: (row) => (
        <span className="rounded bg-primary-soft px-2 py-0.5 font-mono text-xs font-medium text-primary">
          {row.action}
        </span>
      ),
    },
    { key: 'details', label: 'Details' },
    {
      key: 'ip',
      label: 'IP Address',
      render: (row) => <span className="font-mono text-xs text-muted">{row.ip}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Log"
        subtitle="Tenant-scoped audit trail of authentication, role, and team events"
      />
      <Card noPadding>
        <Table
          columns={columns}
          data={logs}
          emptyMessage="No activity recorded yet for this firm."
        />
      </Card>
    </div>
  );
}
