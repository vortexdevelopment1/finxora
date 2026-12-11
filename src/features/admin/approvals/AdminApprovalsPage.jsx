import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as staffRoleService from '../../../services/admin/staffRoleService';

export default function AdminApprovalsPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [reqOpen, setReqOpen] = useState(false);
  const [action, setAction] = useState(staffRoleService.SENSITIVE_ACTIONS[0]);
  const [targetSummary, setTargetSummary] = useState('');
  const [reason, setReason] = useState('');

  const settings = useMemo(() => staffRoleService.getApprovalSettings(), [tick]);
  const requests = useMemo(() => staffRoleService.getApprovalRequests(), [tick]);

  const handleResolve = (id, decision) => {
    try {
      staffRoleService.resolveApproval(id, decision);
      setTick((t) => t + 1);
      addToast({ type: decision === 'Approve' ? 'success' : 'info', title: `Request ${decision}d` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Approval Blocked', message: err.message });
    }
  };

  const handleRequest = (e) => {
    e.preventDefault();
    try {
      staffRoleService.requestApproval({ action, targetSummary, reason });
      setReqOpen(false);
      setTargetSummary('');
      setReason('');
      setTick((t) => t + 1);
      addToast({ type: 'info', title: 'Approval request submitted' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sensitive Action Approvals"
        subtitle="Second-user approval queue for Filer data access, refunds, plan overrides, and deletions"
        actions={
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-border bg-surface px-3 py-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.requireApproval}
                onChange={(e) => {
                  staffRoleService.setRequireApproval(e.target.checked);
                  setTick((t) => t + 1);
                }}
                className="accent-primary shrink-0"
              />
              <span>Require approval</span>
            </label>
            <Button size="sm" className="whitespace-nowrap shrink-0" onClick={() => setReqOpen(true)}>
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Request Sensitive Action</span>
            </Button>
          </div>
        }
      />

      <Card noPadding>
        <Table
          columns={[
            { key: 'requesterName', label: 'Requester' },
            { key: 'action', label: 'Action' },
            { key: 'targetSummary', label: 'Target' },
            { key: 'reason', label: 'Reason' },
            {
              key: 'status',
              label: 'Status',
              render: (r) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    r.status === 'Approved'
                      ? 'bg-success/12 text-success'
                      : r.status === 'Rejected'
                        ? 'bg-danger/12 text-danger'
                        : 'bg-warning/12 text-warning'
                  }`}
                >
                  {r.status}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'Decision',
              align: 'right',
              render: (r) =>
                r.status === 'Pending' ? (
                  <div className="inline-flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => handleResolve(r.id, 'Approve')}>
                      <Check className="h-3.5 w-3.5 text-success" />
                      Approve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleResolve(r.id, 'Reject')}>
                      <X className="h-3.5 w-3.5 text-danger" />
                      Reject
                    </Button>
                  </div>
                ) : (
                  <span className="text-xs text-muted">{r.reviewerName}</span>
                ),
            },
          ]}
          data={requests}
        />
      </Card>

      <Modal isOpen={reqOpen} onClose={() => setReqOpen(false)} title="Request Sensitive Action">
        <form onSubmit={handleRequest} className="space-y-3 text-xs">
          <Select
            label="Sensitive Action"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            options={staffRoleService.SENSITIVE_ACTIONS}
          />
          <Input
            label="Target Record"
            required
            value={targetSummary}
            onChange={(e) => setTargetSummary(e.target.value)}
            placeholder="e.g. Sharma & Associates – Refund ₹2,500"
          />
          <textarea
            rows={2}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Business justification..."
            className="w-full rounded border border-border bg-bg p-2.5"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReqOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
