import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, RotateCcw, XCircle } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import Table from '../../../components/ui/Table';
import { ROUTES } from '../../../constants/routes';
import * as filingService from '../../../services/filingService';

export default function FilingQueuePage() {
  const [queue, setQueue] = useState(() => filingService.getFilingQueue());
  const [processing, setProcessing] = useState(false);
  const startedRef = useRef(false);

  const runQueue = async () => {
    if (processing) return;
    setProcessing(true);
    try {
      await filingService.processFilingQueue({
        onUpdate: (next) => setQueue([...next]),
      });
    } finally {
      setProcessing(false);
    }
  };

  // Auto-resume queued items on page load / refresh
  useEffect(() => {
    if (startedRef.current) return;
    const hasPending = filingService
      .getFilingQueue()
      .some((q) => ['Queued', 'Running'].includes(q.state));
    if (hasPending) {
      startedRef.current = true;
      runQueue();
    }
  });

  const total = queue.length;
  const completed = queue.filter((q) => ['Filed', 'Failed'].includes(q.state)).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const columns = [
    {
      key: 'clientName',
      label: 'Client',
      render: (q) => (
        <Link to={`/filer/returns/${q.returnId}`} className="font-medium text-primary hover:underline">
          {q.clientName}
        </Link>
      ),
    },
    { key: 'pan', label: 'PAN', render: (q) => <PAN value={q.pan} /> },
    { key: 'itrForm', label: 'Form', render: (q) => <span className="font-mono text-xs">{q.itrForm}</span> },
    {
      key: 'state',
      label: 'Queue State',
      render: (q) => {
        const cls =
          q.state === 'Filed'
            ? 'bg-success/12 text-success border-success/30'
            : q.state === 'Failed'
              ? 'bg-danger/12 text-danger border-danger/30'
              : q.state.startsWith('Retrying')
                ? 'bg-warning/12 text-warning border-warning/30'
                : 'bg-info/12 text-info border-info/30';
        return (
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
            {q.state}
          </span>
        );
      },
    },
    {
      key: 'error',
      label: 'Details',
      render: (q) => <span className="text-xs text-danger">{q.error || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bulk Filing Queue"
        subtitle="Processes 2 returns concurrently with automatic 3-attempt backoff"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={ROUTES.FILER.RETURNS}>
              <Button size="sm" variant="outline">
                Back to Returns
              </Button>
            </Link>
            <Button
              size="sm"
              variant="outline"
              disabled={processing}
              onClick={() => {
                filingService.cancelQueuedItems();
                setQueue(filingService.getFilingQueue());
              }}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Queued
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={processing}
              onClick={() => {
                filingService.retryFailedQueueItems();
                setQueue(filingService.getFilingQueue());
                runQueue();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Failed
            </Button>
            <Button size="sm" loading={processing} onClick={runQueue}>
              <Play className="h-3.5 w-3.5" />
              Process Queue
            </Button>
          </div>
        }
      />

      <Card>
        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-text">
              Progress: {completed} / {total} processed
            </span>
            <span className="font-mono text-muted">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </Card>

      <Card noPadding>
        <Table
          columns={columns}
          data={queue}
          emptyMessage="Queue is empty. Select Approved returns on the Returns page and click 'File Selected'."
        />
      </Card>
    </div>
  );
}
