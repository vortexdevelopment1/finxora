import { useState } from 'react';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import * as messagingService from '../../../services/messagingService';

export default function MessagingLogPage() {
  const [messages] = useState(() => messagingService.getMessages());

  const columns = [
    {
      key: 'timestamp',
      label: 'Time',
      render: (m) => (
        <span className="font-mono text-xs text-muted">
          {new Date(m.timestamp).toLocaleString('en-IN')}
        </span>
      ),
    },
    { key: 'channel', label: 'Channel' },
    {
      key: 'recipientMasked',
      label: 'Recipient',
      render: (m) => <span className="font-mono text-xs">{m.recipientMasked}</span>,
    },
    { key: 'templateName', label: 'Template' },
    {
      key: 'status',
      label: 'Status',
      render: (m) => {
        const cls =
          m.status === 'Failed'
            ? 'bg-danger/12 text-danger'
            : m.status === 'Read'
              ? 'bg-success/12 text-success'
              : 'bg-primary-soft text-primary';
        return (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
            {m.status}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Messaging Log"
        subtitle="Mock Email and WhatsApp communications sent to clients"
      />
      <Card noPadding>
        <Table
          columns={columns}
          data={messages}
          emptyMessage="No messages sent yet. Use 'Send to client' on a Filed or Verified return."
        />
      </Card>
    </div>
  );
}
