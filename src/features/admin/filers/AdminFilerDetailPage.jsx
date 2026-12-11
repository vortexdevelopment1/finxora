import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as adminFilerService from '../../../services/admin/adminFilerService';

export default function AdminFilerDetailPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const { addToast } = useToast();

  const [tick, setTick] = useState(0);
  const [nowMs] = useState(() => Date.now());
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendDays, setExtendDays] = useState('30');
  const [extendReason, setExtendReason] = useState('');
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [plan, setPlan] = useState('');
  const [customClientLimit, setCustomClientLimit] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [supportClients, setSupportClients] = useState(null);

  const detail = useMemo(() => adminFilerService.getFilerTenantDetail(id), [id, tick]);
  const hasGrant = useMemo(
    () => (detail && session ? adminFilerService.hasActiveSupportGrant(detail.id, session.userId) : false),
    [detail, session, tick]
  );

  if (!detail) {
    return (
      <EmptyState
        title="Filer account not found"
        action={
          <Link to={ROUTES.ADMIN.FILERS}>
            <Button size="sm" variant="outline">
              Back to Filers
            </Button>
          </Link>
        }
      />
    );
  }

  const handleSaveOverride = (e) => {
    e.preventDefault();
    try {
      const res = adminFilerService.updateTenantOverrides(detail.id, {
        plan: plan || undefined,
        overrides: customClientLimit ? { clientLimit: Number(customClientLimit) } : undefined,
        reason: overrideReason || 'Admin override',
      });
      setOverrideOpen(false);
      setTick((t) => t + 1);
      addToast({
        type: res.pendingApproval ? 'info' : 'success',
        title: res.pendingApproval ? 'Submitted to Approval Queue' : 'Overrides Applied',
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleSupportAccess = () => {
    try {
      const res = adminFilerService.requestSupportClientAccess(detail.id, 'Customer support troubleshooting');
      setTick((t) => t + 1);
      addToast({
        type: res.pendingApproval ? 'info' : 'success',
        title: res.pendingApproval
          ? 'Support Access Pending Approval'
          : '30-Minute Support Access Granted',
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Access Denied', message: err.message });
    }
  };

  const handleLoadSupportClients = () => {
    try {
      const list = adminFilerService.getTenantClientsForSupport(detail.id);
      setSupportClients(list);
    } catch (err) {
      addToast({ type: 'danger', title: 'Access Expired/Denied', message: err.message });
    }
  };

  const handleExtendValidity = (e) => {
    e.preventDefault();
    try {
      adminFilerService.extendTenantValidity(detail.id, extendDays, extendReason);
      setExtendOpen(false);
      setExtendReason('');
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Extended validity by +${extendDays} days` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleCloseAccount = (e) => {
    e.preventDefault();
    try {
      adminFilerService.closeTenantAccount(detail.id, closeReason);
      setCloseOpen(false);
      setCloseReason('');
      setTick((t) => t + 1);
      addToast({ type: 'warning', title: 'Account Closed (30-day export window active)' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const closedExportDaysLeft =
    detail.status === 'Closed' && detail.exportExpiresAt
      ? Math.max(0, Math.ceil((new Date(detail.exportExpiresAt).getTime() - nowMs) / (24 * 60 * 60 * 1000)))
      : null;

  return (
    <div className="space-y-5">
      <Link to={ROUTES.ADMIN.FILERS} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Filer Accounts
      </Link>

      <PageHeader
        title={detail.firmName}
        subtitle={`PAN: ${detail.pan} • Plan: ${detail.plan} • Status: ${detail.subMode}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <AdminCan module="Filer Accounts" action="Edit">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPlan(detail.plan);
                  setOverrideOpen(true);
                }}
              >
                Plan / Overrides
              </Button>
              <Button size="sm" variant="outline" onClick={() => setExtendOpen(true)}>
                Extend Validity
              </Button>
              {detail.status !== 'Closed' && (
                <Button size="sm" variant="danger" onClick={() => setCloseOpen(true)}>
                  Close Account
                </Button>
              )}
            </AdminCan>
            <Button size="sm" onClick={hasGrant ? handleLoadSupportClients : handleSupportAccess}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {hasGrant ? 'View Client Data (30m Grant)' : 'Request Support Access'}
            </Button>
          </div>
        }
      />

      {detail.convertedFromLeadId && (
        <div className="rounded-lg border border-primary/25 bg-primary-soft/40 px-4 py-2 text-xs text-text">
          Converted from lead{' '}
          <Link to={`/admin/leads/${detail.convertedFromLeadId}`} className="font-mono font-semibold text-primary underline">
            {detail.convertedFromLeadId}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs text-muted">Members</p>
          <p className="mt-1 font-mono text-xl font-bold">
            {detail.usage.membersCount} / {detail.usage.memberLimit}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Clients</p>
          <p className="mt-1 font-mono text-xl font-bold">
            {detail.usage.clientsCount} / {detail.usage.clientLimit === Infinity ? '∞' : detail.usage.clientLimit}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Returns Filed</p>
          <p className="mt-1 font-mono text-xl font-bold">{detail.usage.returnsCount}</p>
        </Card>
        <Card>
          <p className="text-xs text-muted">Days Remaining</p>
          <p className="mt-1 font-mono text-xl font-bold">{detail.daysLeft}d</p>
        </Card>
      </div>

      {supportClients && (
        <Card title="Support Read-Only Client Data (Logged)" noPadding>
          <Table
            columns={[
              { key: 'name', label: 'Client Name' },
              { key: 'pan', label: 'PAN', render: (c) => <PAN value={c.pan} /> },
              { key: 'status', label: 'Entity Status' },
            ]}
            data={supportClients}
          />
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Team Members" noPadding>
          <Table
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'email', label: 'Email' },
              { key: 'role', label: 'Role' },
              { key: 'status', label: 'Status' },
            ]}
            data={detail.members}
          />
        </Card>

        <Card title="Billing Invoices" noPadding>
          <Table
            columns={[
              { key: 'invoiceNumber', label: 'Invoice' },
              { key: 'planName', label: 'Plan' },
              { key: 'total', label: 'Total', align: 'right', render: (i) => <Amount value={i.pricing?.total || 0} /> },
            ]}
            data={detail.invoices}
            emptyMessage="No invoices yet."
          />
        </Card>
      </div>

      {detail.status === 'Closed' && (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-2.5 text-xs text-danger">
          <strong>Account Closed:</strong> Owner has read-only export access for{' '}
          <strong>{closedExportDaysLeft} day(s)</strong> (until {detail.exportExpiresAt?.slice(0, 10)}).
        </div>
      )}

      <Modal isOpen={overrideOpen} onClose={() => setOverrideOpen(false)} title="Plan & Limit Overrides">
        <form onSubmit={handleSaveOverride} className="space-y-3 text-xs">
          <Select
            label="Plan"
            value={plan}
            onChange={(e) => setPlan(e.target.value)}
            options={['Trial', 'Solo', 'Professional', 'Enterprise']}
          />
          <Input
            label="Custom Client Limit Override (Optional)"
            type="number"
            value={customClientLimit}
            onChange={(e) => setCustomClientLimit(e.target.value)}
            placeholder="e.g. 1000"
          />
          <Input
            label="Reason (Required if approval enabled)"
            required
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="Enterprise SLA adjustment"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOverrideOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save / Submit</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={extendOpen} onClose={() => setExtendOpen(false)} title="Extend Subscription Validity" size="sm">
        <form onSubmit={handleExtendValidity} className="space-y-3 text-xs">
          <Input
            label="Days to Extend (+N)"
            type="number"
            min="1"
            required
            value={extendDays}
            onChange={(e) => setExtendDays(e.target.value)}
          />
          <Input
            label="Reason (Required)"
            required
            value={extendReason}
            onChange={(e) => setExtendReason(e.target.value)}
            placeholder="Grace extension for enterprise onboarding"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setExtendOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Extend Validity</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={closeOpen} onClose={() => setCloseOpen(false)} title="Close Filer Account" size="sm">
        <form onSubmit={handleCloseAccount} className="space-y-3 text-xs">
          <p className="text-muted">
            Closing this account switches it to read-only export mode for 30 days (Owner only), after which login is blocked.
          </p>
          <Input
            label="Closure Reason (Required)"
            required
            value={closeReason}
            onChange={(e) => setCloseReason(e.target.value)}
            placeholder="Firm requested closure"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCloseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Close Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
