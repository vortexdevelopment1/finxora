import { useMemo, useState } from 'react';
import { Copy, Edit2, Plus, Power, Trash2 } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as staffRoleService from '../../../services/admin/staffRoleService';

function emptyPermGrid() {
  const g = {};
  staffRoleService.ADMIN_MODULES.forEach((m) => {
    g[m] = {};
    staffRoleService.ADMIN_ACTIONS.forEach((a) => {
      g[m][a] = false;
    });
  });
  return g;
}

export default function AdminRolesPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState('All records');
  const [perms, setPerms] = useState(emptyPermGrid);

  const roles = useMemo(() => staffRoleService.getAdminRoles(), [tick]);
  const staff = useMemo(() => staffRoleService.getStaffUsers(), [tick]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setScope('All records');
    setPerms(emptyPermGrid());
    setModalOpen(true);
  };

  const openEdit = (role) => {
    setEditing(role);
    setName(role.name);
    setDescription(role.description || '');
    setScope(role.scope || 'All records');
    setPerms(structuredClone(role.permissions || emptyPermGrid()));
    setModalOpen(true);
  };

  const toggleCell = (mod, act) => {
    setPerms((prev) => ({
      ...prev,
      [mod]: { ...prev[mod], [act]: !prev[mod]?.[act] },
    }));
  };

  const toggleRow = (mod) => {
    const allTrue = staffRoleService.ADMIN_ACTIONS.every((a) => perms[mod]?.[a]);
    setPerms((prev) => {
      const nextRow = {};
      staffRoleService.ADMIN_ACTIONS.forEach((a) => {
        nextRow[a] = !allTrue;
      });
      return { ...prev, [mod]: nextRow };
    });
  };

  const toggleColumn = (act) => {
    const allTrue = staffRoleService.ADMIN_MODULES.every((m) => perms[m]?.[act]);
    setPerms((prev) => {
      const next = { ...prev };
      staffRoleService.ADMIN_MODULES.forEach((m) => {
        next[m] = { ...next[m], [act]: !allTrue };
      });
      return next;
    });
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      if (editing) {
        staffRoleService.updateRole(editing.id, { name, description, scope, permissions: perms });
        addToast({ type: 'success', title: 'Role updated' });
      } else {
        staffRoleService.createRole({ name, description, scope, permissions: perms });
        addToast({ type: 'success', title: 'Role created' });
      }
      setModalOpen(false);
      setTick((t) => t + 1);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleDelete = (role) => {
    try {
      staffRoleService.deleteRole(role.id);
      setTick((t) => t + 1);
      addToast({ type: 'info', title: `Deleted ${role.name}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Delete Blocked', message: err.message });
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Role',
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium text-text">
            {r.name}{' '}
            {r.isSystem && (
              <span className="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                System
              </span>
            )}
          </p>
          <p className="text-xs text-muted">{r.description}</p>
        </div>
      ),
    },
    { key: 'scope', label: 'Data Scope' },
    {
      key: 'assigned',
      label: 'Users',
      align: 'right',
      render: (r) => staff.filter((u) => (u.adminRoles || []).includes(r.id)).length,
    },
    {
      key: 'active',
      label: 'Status',
      render: (r) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            r.active ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'
          }`}
        >
          {r.active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <AdminCan module="Roles" action="Create">
            <Button
              size="sm"
              variant="ghost"
              title="Clone role"
              onClick={() => {
                staffRoleService.cloneRole(r.id);
                setTick((t) => t + 1);
                addToast({ type: 'success', title: `Cloned ${r.name}` });
              }}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </AdminCan>
          {!r.isSystem && (
            <>
              <AdminCan module="Roles" action="Edit">
                <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    staffRoleService.toggleRoleStatus(r.id);
                    setTick((t) => t + 1);
                  }}
                >
                  <Power className="h-3.5 w-3.5" />
                </Button>
              </AdminCan>
              <AdminCan module="Roles" action="Delete">
                <Button size="sm" variant="ghost" onClick={() => handleDelete(r)}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </AdminCan>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Internal Staff Roles & Permissions"
        subtitle="Module-wise RBAC matrix and data scope for Enreta back-office staff"
        actions={
          <AdminCan module="Roles" action="Create">
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Create Role
            </Button>
          </AdminCan>
        }
      />

      <Card noPadding>
        <Table columns={columns} data={roles} />
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Role: ${editing.name}` : 'Create Admin Role'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Role Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Select
              label="Data Scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              options={staffRoleService.DATA_SCOPES}
            />
          </div>
          <Input
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="max-h-72 overflow-auto rounded border border-border">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 border-b border-border bg-bg text-muted">
                <tr>
                  <th className="px-2.5 py-2">Module (Click to toggle row)</th>
                  {staffRoleService.ADMIN_ACTIONS.map((act) => (
                    <th key={act} className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggleColumn(act)}
                        className="hover:text-primary cursor-pointer font-semibold"
                        title={`Toggle all ${act}`}
                      >
                        {act}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {staffRoleService.ADMIN_MODULES.map((mod) => (
                  <tr key={mod} className="hover:bg-bg/60">
                    <td className="px-2.5 py-1.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleRow(mod)}
                        className="text-left hover:text-primary cursor-pointer"
                      >
                        {mod}
                      </button>
                    </td>
                    {staffRoleService.ADMIN_ACTIONS.map((act) => (
                      <td key={act} className="px-2 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(perms[mod]?.[act])}
                          onChange={() => toggleCell(mod, act)}
                          className="accent-primary cursor-pointer"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Role</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
