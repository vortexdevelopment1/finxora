import { useCallback, useState } from 'react';
import { Copy, UserPlus } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { ROLES } from '../../../constants/permissions';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as teamService from '../../../services/teamService';

const ROLE_OPTIONS = [ROLES.OWNER, ROLES.REVIEWER, ROLES.STAFF];

export default function TeamPage() {
  const { session, refreshSession } = useAuth();
  const { addToast } = useToast();

  const [tenant, setTenant] = useState(() => teamService.getTenant());
  const [members, setMembers] = useState(() => teamService.getTeamMembers());

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', role: ROLES.STAFF });
  const [inviteError, setInviteError] = useState('');
  const [generatedLink, setGeneratedLink] = useState('');

  const reload = useCallback(() => {
    setTenant(teamService.getTenant());
    setMembers(teamService.getTeamMembers());
    refreshSession();
  }, [refreshSession]);

  const limit = tenant?.memberLimit || 3;
  const isAtLimit = members.length >= limit;

  const handleInviteSubmit = (e) => {
    e.preventDefault();
    setInviteError('');
    try {
      const res = teamService.inviteMember(inviteForm);
      setGeneratedLink(res.inviteLink);
      setInviteForm({ name: '', email: '', role: ROLES.STAFF });
      reload();
      addToast({
        type: 'success',
        title: 'Invitation Created',
        message: `${res.member.name} added with Invited status.`,
      });
    } catch (err) {
      setInviteError(err.message);
    }
  };

  const handleRoleChange = (memberId, newRole) => {
    try {
      teamService.changeMemberRole(memberId, newRole);
      reload();
      addToast({ type: 'success', title: 'Role Updated' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Action Failed', message: err.message });
    }
  };

  const handleToggleStatus = (memberId) => {
    try {
      const updated = teamService.toggleMemberStatus(memberId);
      reload();
      addToast({
        type: 'info',
        title: `Member ${updated.status}`,
        message: updated.email,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Action Failed', message: err.message });
    }
  };

  const handleSettingToggle = (key) => (e) => {
    try {
      teamService.updateTenantSettings({ [key]: e.target.checked });
      reload();
      addToast({ type: 'success', title: 'Permission setting updated' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Update Failed', message: err.message });
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Member',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-text">{row.name}</p>
          <p className="text-xs text-muted">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (row) =>
        row.id === session?.userId ? (
          <span className="font-medium text-text">{row.role} (You)</span>
        ) : (
          <select
            aria-label={`Role for ${row.name}`}
            value={row.role}
            onChange={(e) => handleRoleChange(row.id, e.target.value)}
            className="h-8 rounded-md border border-border bg-bg px-2 text-xs text-text focus:border-primary focus:outline-none cursor-pointer"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => {
        const badgeStyle =
          row.status === 'Active'
            ? 'bg-success/12 text-success border-success/30'
            : row.status === 'Invited'
              ? 'bg-info/12 text-info border-info/30'
              : 'bg-danger/12 text-danger border-danger/30';
        return (
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}>
            {row.status}
          </span>
        );
      },
    },
    {
      key: 'lastLoginAt',
      label: 'Last Login',
      render: (row) => (
        <span className="font-mono text-xs text-muted">
          {row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString('en-IN') : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        row.id !== session?.userId ? (
          <Button
            size="sm"
            variant={row.status === 'Deactivated' ? 'outline' : 'ghost'}
            onClick={() => handleToggleStatus(row.id)}
          >
            {row.status === 'Deactivated' ? 'Reactivate' : 'Deactivate'}
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Management"
        subtitle={`${tenant?.firmName} • ${tenant?.plan} Plan`}
        actions={
          <div className="flex items-center gap-3">
            <span className="rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-xs font-medium text-text">
              {members.length} / {limit} members
            </span>
            <Button
              size="sm"
              onClick={() => {
                setGeneratedLink('');
                setInviteError('');
                setInviteOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              Invite Member
            </Button>
          </div>
        }
      />

      {isAtLimit && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          Trial plan limit reached ({members.length}/{limit} members). Upgrade your subscription in
          Billing to invite additional team members.
        </div>
      )}

      <Card noPadding>
        <Table columns={columns} data={members} stickyHeader={false} />
      </Card>

      <Card
        title="Role Permission Overrides"
        subtitle="Configure optional capabilities for Reviewer and Staff roles"
      >
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-bg/50 px-4 py-3 cursor-pointer">
            <div>
              <p className="font-medium text-text">Reviewer can view client credentials</p>
              <p className="text-xs text-muted">
                Allows Reviewers to view masked/stored Income Tax portal passwords.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(tenant?.settings?.reviewerCanViewCredentials)}
              onChange={handleSettingToggle('reviewerCanViewCredentials')}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-bg/50 px-4 py-3 cursor-pointer">
            <div>
              <p className="font-medium text-text">Staff can file returns</p>
              <p className="text-xs text-muted">
                Allows Staff / Preparers to submit approved returns directly to ERI.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(tenant?.settings?.staffCanFileReturns)}
              onChange={handleSettingToggle('staffCanFileReturns')}
              className="h-4 w-4 accent-primary"
            />
          </label>
        </div>
      </Card>

      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        subtitle={`Usage: ${members.length} / ${limit} members`}
      >
        {generatedLink ? (
          <div className="space-y-4">
            <p className="text-sm text-text">
              Mock invite link generated. Share this link with your team member (default demo
              password: <code className="font-mono">Demo@123</code>):
            </p>
            <div className="flex items-center gap-2 rounded-md border border-border bg-bg p-2.5">
              <code className="flex-1 truncate font-mono text-xs text-primary">{generatedLink}</code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(generatedLink);
                  addToast({ type: 'info', title: 'Invite link copied' });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setInviteOpen(false)}>Done</Button>
            </div>
          </div>
        ) : isAtLimit ? (
          <div className="space-y-4">
            <p className="text-sm text-danger">
              Trial plan limit reached ({members.length} / {limit} members). Please upgrade your
              plan before inviting more members.
            </p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInviteSubmit} className="space-y-4">
            {inviteError && (
              <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                {inviteError}
              </div>
            )}
            <Input
              label="Full Name"
              required
              value={inviteForm.name}
              onChange={(e) => setInviteForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Riya Kapoor"
            />
            <Input
              label="Work Email"
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="riya@firm.in"
            />
            <Select
              label="Role"
              value={inviteForm.role}
              onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
              options={ROLE_OPTIONS}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send Invite</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
