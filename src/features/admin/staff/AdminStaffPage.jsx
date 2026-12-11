import { useMemo, useState } from 'react';
import { KeyRound, Plus, Power } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as staffRoleService from '../../../services/admin/staffRoleService';

export default function AdminStaffPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    team: 'Operations',
    reportingManager: '',
    adminRoles: ['role_support_agent'],
  });

  const staff = useMemo(() => staffRoleService.getStaffUsers(), [tick]);
  const roles = useMemo(() => staffRoleService.getAdminRoles(), [tick]);
  const roleMap = useMemo(() => Object.fromEntries(roles.map((r) => [r.id, r.name])), [roles]);

  const handleCreate = (e) => {
    e.preventDefault();
    try {
      staffRoleService.createStaffUser(form);
      setCreateOpen(false);
      setForm({
        name: '',
        email: '',
        mobile: '',
        team: 'Operations',
        reportingManager: '',
        adminRoles: ['role_support_agent'],
      });
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Staff user created (Password: Demo@123)' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Staff Member',
      sortable: true,
      render: (u) => (
        <div>
          <p className="font-medium text-text">{u.name}</p>
          <p className="text-xs text-muted">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'adminRoles',
      label: 'Roles',
      render: (u) =>
        (u.adminRoles || []).map((rid) => roleMap[rid] || rid).join(', ') || u.role,
    },
    { key: 'team', label: 'Team' },
    { key: 'reportingManager', label: 'Manager', render: (u) => u.reportingManager || '—' },
    {
      key: 'status',
      label: 'Status',
      render: (u) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            u.status === 'Active' ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'
          }`}
        >
          {u.status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="inline-flex gap-1">
          <AdminCan module="Staff Users" action="Edit">
            <Button
              size="sm"
              variant="ghost"
              title="Reset password to Demo@123"
              onClick={() => {
                staffRoleService.resetStaffPassword(u.id);
                addToast({ type: 'info', title: `Password reset for ${u.name} (Demo@123)` });
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                try {
                  staffRoleService.toggleStaffStatus(u.id);
                  setTick((t) => t + 1);
                } catch (err) {
                  addToast({ type: 'danger', title: 'Blocked', message: err.message });
                }
              }}
            >
              <Power className="h-3.5 w-3.5" />
            </Button>
          </AdminCan>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enreta Staff Users"
        subtitle="Manage internal staff accounts, assigned roles, teams, and reporting hierarchy"
        actions={
          <AdminCan module="Staff Users" action="Create">
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Staff User
            </Button>
          </AdminCan>
        }
      />

      <Card noPadding>
        <Table columns={columns} data={staff} />
      </Card>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Internal Staff User">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <Input
            label="Full Name"
            required
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label="Mobile"
              value={form.mobile}
              onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Team"
              value={form.team}
              onChange={(e) => setForm((p) => ({ ...p, team: e.target.value }))}
            />
            <Input
              label="Reporting Manager"
              value={form.reportingManager}
              onChange={(e) => setForm((p) => ({ ...p, reportingManager: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <p className="font-medium text-text">Assign Roles</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-auto rounded border border-border bg-bg p-2">
              {roles.map((r) => (
                <label key={r.id} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.adminRoles.includes(r.id)}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        adminRoles: e.target.checked
                          ? [...p.adminRoles, r.id]
                          : p.adminRoles.filter((x) => x !== r.id),
                      }))
                    }
                    className="accent-primary"
                  />
                  <span>{r.name}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
