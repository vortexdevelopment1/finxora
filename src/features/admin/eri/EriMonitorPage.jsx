import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, Search, ServerCrash } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as eriClient from '../../../services/eri/eriClient';

export default function EriMonitorPage() {
  const { addToast } = useToast();
  const [logs, setLogs] = useState(() => eriClient.getEriLogs());
  const [cfg, setCfg] = useState(() => eriClient.getEriConfig());
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const togglePortal = () => {
    const next = eriClient.setEriConfig({ portalDown: !cfg.portalDown });
    setCfg(next);
    addToast({
      type: next.portalDown ? 'danger' : 'success',
      title: next.portalDown ? 'ERI Portal Marked DOWN' : 'ERI Portal Online',
    });
  };

  const stats = useMemo(() => {
    const total = logs.length;
    const ok = logs.filter((l) => l.status === 'SUCCESS').length;
    const successRate = total > 0 ? Math.round((ok / total) * 100) : 100;
    const avgLatency =
      total > 0 ? Math.round(logs.reduce((s, l) => s + (l.durationMs || 0), 0) / total) : 0;

    const errorsByCode = {};
    logs.forEach((l) => {
      if (l.errorCode) {
        errorsByCode[l.errorCode] = (errorsByCode[l.errorCode] || 0) + 1;
      }
    });

    const hourBuckets = Array.from({ length: 6 }, (_, i) => ({
      label: `-${5 - i}h`,
      count: i === 5 ? total : Math.max(0, Math.floor((total * (i + 1)) / 10)),
    }));

    return { total, ok, successRate, avgLatency, errorsByCode, hourBuckets };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.endpoint.toLowerCase().includes(q) ||
        l.status.toLowerCase().includes(q) ||
        (l.errorCode || '').toLowerCase().includes(q) ||
        JSON.stringify(l.maskedRequest).toLowerCase().includes(q)
    );
  }, [logs, search]);

  const maxBucket = Math.max(1, ...stats.hourBuckets.map((b) => b.count));

  const columns = [
    {
      key: 'timestamp',
      label: 'Time',
      render: (l) => (
        <span className="font-mono text-xs text-muted">
          {new Date(l.timestamp).toLocaleTimeString('en-IN')}
        </span>
      ),
    },
    { key: 'endpoint', label: 'Endpoint', render: (l) => <span className="font-mono text-xs">{l.endpoint}</span> },
    {
      key: 'status',
      label: 'Status',
      render: (l) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            l.status === 'SUCCESS'
              ? 'bg-success/12 text-success'
              : 'bg-danger/12 text-danger'
          }`}
        >
          {l.status} {l.errorCode ? `(${l.errorCode})` : ''}
        </span>
      ),
    },
    {
      key: 'durationMs',
      label: 'Latency',
      align: 'right',
      render: (l) => <span className="font-mono text-xs">{l.durationMs} ms</span>,
    },
    { key: 'attempt', label: 'Attempt', align: 'right' },
    {
      key: 'inspect',
      label: 'Payload',
      align: 'right',
      render: (l) => (
        <Button size="sm" variant="ghost" onClick={() => setSelectedLog(l)}>
          <Eye className="h-3.5 w-3.5" />
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="ERI Gateway Monitor"
        subtitle="Real-time mock ERI API telemetry, error codes, and portal availability"
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setLogs(eriClient.getEriLogs())}>
              Refresh Logs
            </Button>
            <Button
              size="sm"
              variant={cfg.portalDown ? 'danger' : 'secondary'}
              onClick={togglePortal}
            >
              {cfg.portalDown ? <ServerCrash className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Portal: {cfg.portalDown ? 'DOWN' : 'ONLINE'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-muted">Success Rate</p>
          <p className="mt-1 font-mono text-2xl font-bold text-primary">{stats.successRate}%</p>
          <p className="text-xs text-muted">{stats.ok} / {stats.total} calls</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Average Latency</p>
          <p className="mt-1 font-mono text-2xl font-bold text-text">{stats.avgLatency} ms</p>
          <p className="text-xs text-muted">Configured failure rate: {Math.round((cfg.failureRate || 0) * 100)}%</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Failures by Error Code</p>
          <div className="mt-2 space-y-1 text-xs">
            {Object.keys(stats.errorsByCode).length === 0 ? (
              <span className="text-muted">No failures logged</span>
            ) : (
              Object.entries(stats.errorsByCode).map(([code, count]) => (
                <div key={code} className="flex justify-between font-mono text-danger">
                  <span>{code}</span>
                  <span>{count}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Inline SVG Calls-Per-Hour Chart */}
      <Card title="Calls Per Hour (Recent Window)">
        <div className="flex items-end gap-4 pt-2 h-32">
          {stats.hourBuckets.map((b) => {
            const heightPct = Math.max(8, Math.round((b.count / maxBucket) * 100));
            return (
              <div key={b.label} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
                <span className="font-mono text-[11px] text-muted">{b.count}</span>
                <div
                  className="w-full max-w-12 rounded-t bg-primary/80 transition-all"
                  style={{ height: `${heightPct}%` }}
                />
                <span className="font-mono text-[11px] text-muted">{b.label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search endpoint, error code, PAN..."
            className="h-9 w-full rounded-md border border-border bg-bg pl-9 pr-3 text-xs focus:border-primary focus:outline-none"
          />
        </div>
      </Card>

      <Card noPadding>
        <Table columns={columns} data={filteredLogs} emptyMessage="No ERI API calls logged yet." />
      </Card>

      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`API Log: ${selectedLog?.endpoint}`}
        subtitle={selectedLog ? new Date(selectedLog.timestamp).toLocaleString('en-IN') : ''}
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div>
              <p className="mb-1 font-semibold text-muted">Masked Request</p>
              <pre className="overflow-auto rounded border border-border bg-bg p-3 font-mono text-[11px]">
                {JSON.stringify(selectedLog.maskedRequest, null, 2)}
              </pre>
            </div>
            <div>
              <p className="mb-1 font-semibold text-muted">Response</p>
              <pre className="overflow-auto rounded border border-border bg-bg p-3 font-mono text-[11px]">
                {JSON.stringify(selectedLog.response, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
