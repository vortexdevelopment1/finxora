import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, GitMerge, Lock, Send, ShieldCheck } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { getTenantUsage } from '../../../services/billingService';
import * as db from '../../../services/db';
import * as ticketService from '../../../services/support/ticketService';

export default function AdminTicketDetailPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [replyBody, setReplyBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState('');

  const ticket = useMemo(() => ticketService.getAdminTicketById(id), [id, tick]);
  const savedReplies = useMemo(() => ticketService.getSavedReplies(), []);
  const allAgents = useMemo(
    () =>
      db
        .get('users', [])
        .filter(
          (u) =>
            u.portal === 'admin' &&
            u.status !== 'Deactivated' &&
            (u.adminRoles || []).some((r) =>
              ['role_support_agent', 'role_support_manager', 'role_finance'].includes(r)
            )
        ),
    []
  );
  const mergeCandidates = useMemo(
    () =>
      ticket
        ? db
            .get('support_tickets', [])
            .filter((t) => t.id !== ticket.id && t.tenantId === ticket.tenantId && t.status !== 'Closed')
        : [],
    [ticket, tick]
  );

  if (!ticket) {
    return (
      <EmptyState
        title="Ticket not found"
        action={
          <Link to={ROUTES.ADMIN.TICKETS}>
            <Button size="sm" variant="outline">
              Back to Tickets
            </Button>
          </Link>
        }
      />
    );
  }

  const tenant = db.get('tenants', []).find((t) => t.id === ticket.tenantId);
  const usage = tenant ? getTenantUsage(tenant.id) : null;

  const handleReply = async (e) => {
    e.preventDefault();
    try {
      await ticketService.addAdminReply(ticket.id, { body: replyBody, internal: isInternal });
      setReplyBody('');
      setTick((t) => t + 1);
      addToast({ type: 'success', title: isInternal ? 'Internal note added' : 'Reply sent to Filer' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleMetaUpdate = (patch) => {
    try {
      ticketService.updateTicketMeta(ticket.id, patch);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Ticket updated' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleApplySavedReply = (srId) => {
    const sr = savedReplies.find((r) => r.id === srId);
    if (!sr) return;
    const rendered = ticketService.renderSavedReply(sr.body, {
      firmName: ticket.firmName,
      ticketId: ticket.id,
      agentName: session?.name || 'Support',
    });
    setReplyBody(rendered);
  };

  const handleMerge = (e) => {
    e.preventDefault();
    try {
      ticketService.mergeTickets(ticket.id, mergeTargetId);
      setMergeOpen(false);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Merged ${ticket.id} into ${mergeTargetId}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <Link to={ROUTES.ADMIN.TICKETS} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Support Queue
      </Link>

      <PageHeader
        title={`${ticket.id} – ${ticket.subject}`}
        subtitle={`${ticket.firmName} • ${ticket.category} • Source: ${ticket.source}`}
        actions={
          <AdminCan module="Tickets" action="Edit">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setMergeTargetId(mergeCandidates[0]?.id || '');
                setMergeOpen(true);
              }}
              disabled={mergeCandidates.length === 0 || ticket.status === 'Closed'}
            >
              <GitMerge className="h-3.5 w-3.5" />
              Merge Duplicate
            </Button>
          </AdminCan>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Card title="Thread & Internal Notes">
            <div className="space-y-3">
              {ticket.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-md border p-3 text-xs ${
                    m.internal
                      ? 'border-warning/50 bg-warning/10'
                      : m.authorType === 'agent'
                        ? 'border-primary/30 bg-primary-soft/30'
                        : 'border-border bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-text">
                      {m.authorName}{' '}
                      {m.internal && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded bg-warning/20 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                          <Lock className="h-2.5 w-2.5" />
                          Internal Note (Hidden from Filer)
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-muted">{m.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-text">{m.body}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleReply} className="mt-4 space-y-3 border-t border-border pt-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                    <input
                      type="radio"
                      checked={!isInternal}
                      onChange={() => setIsInternal(false)}
                    />
                    Public Reply
                  </label>
                  <label className="flex items-center gap-1.5 font-medium text-warning cursor-pointer">
                    <input
                      type="radio"
                      checked={isInternal}
                      onChange={() => setIsInternal(true)}
                    />
                    Internal Note
                  </label>
                </div>

                <select
                  value=""
                  onChange={(e) => handleApplySavedReply(e.target.value)}
                  className="h-8 rounded border border-border bg-surface px-2 text-xs"
                >
                  <option value="">Insert Saved Reply...</option>
                  {savedReplies.map((sr) => (
                    <option key={sr.id} value={sr.id}>
                      {sr.title}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={4}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={isInternal ? 'Write internal note for Enreta team only...' : 'Write public reply to CA firm...'}
                className="w-full rounded border border-border bg-surface p-2.5 text-xs text-text focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end">
                <AdminCan module="Tickets" action="Edit">
                  <Button type="submit" size="sm" variant={isInternal ? 'outline' : 'primary'}>
                    <Send className="h-3.5 w-3.5" />
                    {isInternal ? 'Add Internal Note' : 'Send Public Reply'}
                  </Button>
                </AdminCan>
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card title="Ticket Controls">
            <div className="space-y-3 text-xs">
              <Select
                label="Status"
                value={ticket.status}
                onChange={(e) => handleMetaUpdate({ status: e.target.value })}
                options={ticketService.TICKET_STATUSES}
              />
              <Select
                label="Priority"
                value={ticket.priority}
                onChange={(e) => handleMetaUpdate({ priority: e.target.value })}
                options={ticketService.TICKET_PRIORITIES}
              />
              <Select
                label="Team"
                value={ticket.team}
                onChange={(e) => handleMetaUpdate({ team: e.target.value })}
                options={ticketService.SUPPORT_TEAMS}
              />
              <AdminCan module="Tickets" action="Assign">
                <Select
                  label="Assignee"
                  value={ticket.assignedTo || ''}
                  onChange={(e) => handleMetaUpdate({ assignedTo: e.target.value || null })}
                  options={[
                    { value: '', label: 'Unassigned (Manager Queue)' },
                    ...allAgents.map((a) => ({ value: a.id, label: `${a.name} (${a.supportTeam || a.role})` })),
                  ]}
                />
              </AdminCan>
            </div>
          </Card>

          <Card title="Firm Context">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Firm</span>
                <span className="font-semibold text-text">{tenant?.firmName || ticket.firmName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Plan</span>
                <span className="font-medium text-primary">{tenant?.plan || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Expiry</span>
                <span className="font-mono">{(tenant?.subscriptionExpiresAt || tenant?.trialEndsAt || '—').slice(0, 10)}</span>
              </div>
              {usage && (
                <div className="flex justify-between">
                  <span className="text-muted">Usage</span>
                  <span className="font-mono">{usage.clientsCount} clients • {usage.membersCount} members</span>
                </div>
              )}
              <div className="pt-2">
                <Link to={`/admin/filers/${ticket.tenantId}`}>
                  <Button size="sm" variant="outline" fullWidth>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    View as Support (Approval Flow)
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal isOpen={mergeOpen} onClose={() => setMergeOpen(false)} title="Merge Duplicate Ticket" size="sm">
        <form onSubmit={handleMerge} className="space-y-3 text-xs">
          <p className="text-muted">
            Merging closes <strong>{ticket.id}</strong> and links it to the target ticket.
          </p>
          <Select
            label="Target Ticket"
            value={mergeTargetId}
            onChange={(e) => setMergeTargetId(e.target.value)}
            options={mergeCandidates.map((c) => ({ value: c.id, label: `${c.id} – ${c.subject}` }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMergeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Merge</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
