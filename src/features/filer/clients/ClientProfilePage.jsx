import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckSquare, Edit2, Eye, EyeOff, FilePlus2, Landmark, ShieldCheck } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import PAN from '../../../components/ui/PAN';
import StatusBadge from '../../../components/ui/StatusBadge';
import Table from '../../../components/ui/Table';
import Tabs from '../../../components/ui/Tabs';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import { usePermission } from '../../../hooks/usePermission';
import * as clientService from '../../../services/clientService';
import * as documentService from '../../../services/documentService';
import * as noticeService from '../../../services/noticeService';
import * as returnService from '../../../services/returnService';
import * as teamService from '../../../services/teamService';
import StartReturnModal from '../returns/StartReturnModal';
import TaskModal from '../tasks/TaskModal';
import ClientFormModal from './ClientFormModal';

export default function ClientProfilePage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const canViewCredentials = usePermission('credentials.view');

  const [client, setClient] = useState(() => clientService.getClientById(id));
  const [allClients, setAllClients] = useState(() => clientService.getClients());
  const [members] = useState(() => teamService.getTeamMembers());
  const [activeTab, setActiveTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [startReturnOpen, setStartReturnOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [clientReturns, setClientReturns] = useState(() =>
    client ? returnService.getReturns({ clientId: client.id }) : []
  );
  const clientNotices = useMemo(
    () => (client ? noticeService.getNotices({ clientId: client.id }) : []),
    [client]
  );
  const clientDocs = useMemo(
    () => (client ? documentService.getDocuments({ clientId: client.id }) : []),
    [client]
  );

  const [revealedPassword, setRevealedPassword] = useState('');
  const revealTimerRef = useRef(null);

  const reload = useCallback(() => {
    const c = clientService.getClientById(id);
    setClient(c);
    setAllClients(clientService.getClients());
    setClientReturns(c ? returnService.getReturns({ clientId: c.id }) : []);
  }, [id]);

  useEffect(() => {
    reload();
    setRevealedPassword('');
    setActiveTab('overview');
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [id, reload]);

  const assignee = useMemo(
    () => members.find((m) => m.id === client?.assignedTo)?.name || 'Unassigned',
    [members, client?.assignedTo]
  );

  const groupPeers = useMemo(() => {
    if (!client?.group) return [];
    return allClients.filter((c) => c.group === client.group && c.id !== client.id);
  }, [allClients, client]);

  const activityLogs = useMemo(
    () => (client ? clientService.getClientAuditLogs(client.pan) : []),
    [client]
  );

  const handleReveal = async () => {
    if (revealedPassword) {
      setRevealedPassword('');
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      return;
    }
    try {
      const plain = await clientService.revealPortalPassword(client.id);
      setRevealedPassword(plain);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(() => setRevealedPassword(''), 20000);
    } catch (err) {
      addToast({ type: 'danger', title: 'Access Denied', message: err.message });
    }
  };

  if (!client) {
    return (
      <EmptyState
        title="Client not found"
        description="This client does not exist or belongs to another firm."
        action={
          <Link to={ROUTES.FILER.CLIENTS}>
            <Button size="sm" variant="outline">
              Back to Clients
            </Button>
          </Link>
        }
      />
    );
  }

  const consentBadgeStyle =
    client.eriConsent === 'Active'
      ? 'bg-success/12 text-success border-success/30'
      : client.eriConsent === 'Pending'
        ? 'bg-warning/12 text-warning border-warning/30'
        : 'bg-bg text-muted border-border';

  return (
    <div className="space-y-5">
      <div>
        <Link
          to={ROUTES.FILER.CLIENTS}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Client Master
        </Link>
      </div>

      {/* Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="heading-page">{client.name}</h1>
              <span className="rounded-md border border-border bg-bg px-2 py-0.5 text-xs font-medium text-text">
                {client.status}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${consentBadgeStyle}`}>
                <ShieldCheck className="h-3 w-3" />
                ERI Consent: {client.eriConsent}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
              <span>
                PAN: <PAN value={client.pan} />
              </span>
              <span>
                Group: <strong className="text-text">{client.group || 'None'}</strong>
              </span>
              <span>
                Assigned: <strong className="text-text">{assignee}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setTaskOpen(true)}>
              <CheckSquare className="h-3.5 w-3.5" />
              Create Task
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
              <Edit2 className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button size="sm" onClick={() => setStartReturnOpen(true)}>
              <FilePlus2 className="h-3.5 w-3.5" />
              Start Return
            </Button>
          </div>
        </div>
      </Card>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'returns', label: 'Returns', count: client.returnHistory?.length || 0 },
          { id: 'documents', label: 'Documents', count: clientDocs.length },
          { id: 'notices', label: 'Notices', count: clientNotices.length },
          { id: 'banks', label: 'Bank Accounts', count: client.bankAccounts?.length || 0 },
          { id: 'activity', label: 'Activity', count: activityLogs.length },
        ]}
      />

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card title="Profile & Contact" className="lg:col-span-2">
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">DOB / Incorporation</dt>
                <dd className="font-mono text-text">{client.dobOrIncorporation || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Residential Status</dt>
                <dd className="text-text">{client.residentialStatus}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Mobile</dt>
                <dd className="font-mono text-text">{client.mobile || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Email</dt>
                <dd className="text-text">{client.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Aadhaar Link Status</dt>
                <dd className="text-text">
                  {client.aadhaarLinked === null
                    ? 'N/A'
                    : client.aadhaarLinked
                      ? 'Linked'
                      : 'Not Linked'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Address</dt>
                <dd className="text-text">
                  {[client.address?.line1, client.address?.city, client.address?.state, client.address?.pin]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </dd>
              </div>
            </dl>

            {client.notes && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs text-muted">Internal Notes</p>
                <p className="mt-1 text-sm text-text">{client.notes}</p>
              </div>
            )}
          </Card>

          <div className="space-y-5">
            <Card title="Income Tax Portal Credentials">
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-muted block">User ID</span>
                  <span className="font-mono font-medium text-text">{client.portalUserId}</span>
                </div>
                <div>
                  <span className="text-muted block">Password</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-text">
                      {revealedPassword || client.portalPasswordMasked}
                    </span>
                    {canViewCredentials && client.hasPortalPassword && (
                      <Button size="sm" variant="outline" onClick={handleReveal}>
                        {revealedPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {revealedPassword ? 'Hide' : 'Reveal'}
                      </Button>
                    )}
                  </div>
                  {revealedPassword && (
                    <p className="mt-1 text-[11px] text-warning">Auto-hides after 20 seconds.</p>
                  )}
                </div>
              </div>
            </Card>

            <Card title={`Group Members${client.group ? ` (${client.group})` : ''}`}>
              {groupPeers.length === 0 ? (
                <p className="text-xs text-muted">No other clients in this group.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {groupPeers.map((peer) => (
                    <li key={peer.id} className="flex items-center justify-between">
                      <Link
                        to={`/filer/clients/${peer.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {peer.name}
                      </Link>
                      <PAN value={peer.pan} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'returns' && (
        <Card noPadding>
          <Table
            columns={[
              {
                key: 'ay',
                label: 'Assessment Year',
                sortable: true,
                render: (r) =>
                  r.id ? (
                    <Link
                      to={`/filer/returns/${r.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {r.ay}
                    </Link>
                  ) : (
                    r.assessmentYear
                  ),
              },
              {
                key: 'itrForm',
                label: 'ITR Form',
                sortable: true,
                render: (r) => <span className="font-mono text-xs">{r.itrForm}</span>,
              },
              {
                key: 'returnType',
                label: 'Type',
                render: (r) => r.returnType || 'Historical',
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.status} />,
              },
            ]}
            data={[...clientReturns, ...(client.returnHistory || [])]}
            emptyMessage="No returns recorded yet."
          />
        </Card>
      )}

      {activeTab === 'documents' && (
        <Card noPadding>
          <Table
            columns={[
              { key: 'name', label: 'File Name' },
              { key: 'ay', label: 'AY' },
              { key: 'category', label: 'Category' },
              { key: 'source', label: 'Source' },
              {
                key: 'date',
                label: 'Date',
                render: (d) => <span className="font-mono text-xs">{new Date(d.date).toLocaleDateString('en-IN')}</span>,
              },
            ]}
            data={clientDocs}
            emptyMessage="No documents uploaded or generated for this client yet."
          />
        </Card>
      )}

      {activeTab === 'notices' && (
        <Card noPadding>
          <Table
            columns={[
              {
                key: 'section',
                label: 'Section',
                render: (n) => (
                  <Link to={`/filer/notices/${n.id}`} className="font-medium text-primary hover:underline">
                    {n.section}
                  </Link>
                ),
              },
              { key: 'din', label: 'DIN', render: (n) => <span className="font-mono text-xs">{n.din}</span> },
              { key: 'ay', label: 'AY' },
              { key: 'dueDate', label: 'Due Date', render: (n) => <span className="font-mono text-xs">{n.dueDate}</span> },
              { key: 'status', label: 'Status' },
            ]}
            data={clientNotices}
            emptyMessage="No notices for this client."
          />
        </Card>
      )}

      {activeTab === 'banks' && (
        <Card noPadding>
          <Table
            columns={[
              {
                key: 'bank',
                label: 'Bank',
                render: (b) => (
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Landmark className="h-3.5 w-3.5 text-muted" />
                    {b.bank}
                  </span>
                ),
              },
              {
                key: 'accountNo',
                label: 'Account No',
                render: (b) => <span className="font-mono text-xs">{b.accountNo}</span>,
              },
              {
                key: 'IFSC',
                label: 'IFSC',
                render: (b) => <span className="font-mono text-xs">{b.IFSC}</span>,
              },
              { key: 'type', label: 'Type' },
              {
                key: 'isRefundAccount',
                label: 'Refund Account',
                render: (b) =>
                  b.isRefundAccount ? (
                    <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">
                      Primary Refund
                    </span>
                  ) : (
                    <span className="text-xs text-muted">No</span>
                  ),
              },
            ]}
            data={client.bankAccounts || []}
            emptyMessage="No bank accounts added."
          />
        </Card>
      )}

      {activeTab === 'activity' && (
        <Card noPadding>
          <Table
            columns={[
              {
                key: 'timestamp',
                label: 'Timestamp',
                render: (r) => (
                  <span className="font-mono text-xs text-muted">
                    {new Date(r.timestamp).toLocaleString('en-IN')}
                  </span>
                ),
              },
              { key: 'userName', label: 'User' },
              {
                key: 'action',
                label: 'Action',
                render: (r) => (
                  <span className="rounded bg-primary-soft px-2 py-0.5 font-mono text-xs text-primary">
                    {r.action}
                  </span>
                ),
              },
              { key: 'details', label: 'Details' },
            ]}
            data={activityLogs}
            emptyMessage="No activity logged for this client yet."
          />
        </Card>
      )}

      <ClientFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        client={client}
        members={members}
        onSaved={reload}
      />

      <StartReturnModal
        isOpen={startReturnOpen}
        onClose={() => setStartReturnOpen(false)}
        preselectedClient={client}
      />

      <TaskModal
        isOpen={taskOpen}
        onClose={() => setTaskOpen(false)}
        defaultClientId={client.id}
      />
    </div>
  );
}
