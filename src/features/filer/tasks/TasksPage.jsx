import { useMemo, useState } from 'react';
import { Columns3, List, Plus } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as taskService from '../../../services/taskService';
import * as teamService from '../../../services/teamService';
import TaskModal from './TaskModal';

export default function TasksPage() {
  const { addToast } = useToast();
  const [view, setView] = useState('kanban');
  const [mine, setMine] = useState(false);
  const [memberFilter, setMemberFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [dueThisWeek, setDueThisWeek] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const clients = useMemo(() => clientService.getClients(), []);
  const members = useMemo(() => teamService.getTeamMembers(), []);
  const cMap = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c.name])), [clients]);
  const mMap = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.name])), [members]);

  const tasks = useMemo(
    () =>
      taskService.getTasks({
        mine,
        assignedTo: memberFilter || undefined,
        clientId: clientFilter || undefined,
        overdue,
        dueThisWeek,
      }),
    [mine, memberFilter, clientFilter, overdue, dueThisWeek, tick]
  );

  const handleStatusChange = (taskId, nextStatus) => {
    try {
      taskService.updateTaskStatus(taskId, nextStatus);
      setTick((t) => t + 1);
    } catch (err) {
      addToast({ type: 'danger', title: 'Update Failed', message: err.message });
    }
  };

  const [todayStr] = useState(() => new Date().toISOString().slice(0, 10));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team Tasks"
        subtitle="Track client follow-ups, return preparation, and notice deadlines"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={view === 'list' ? 'secondary' : 'outline'}
              onClick={() => setView('list')}
            >
              <List className="h-3.5 w-3.5" />
              List
            </Button>
            <Button
              size="sm"
              variant={view === 'kanban' ? 'secondary' : 'outline'}
              onClick={() => setView('kanban')}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Task
            </Button>
          </div>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="h-8.5 rounded border border-border bg-bg px-2.5"
          >
            <option value="">All Members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="h-8.5 rounded border border-border bg-bg px-2.5"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-primary" />
            <span>Mine</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} className="accent-primary" />
            <span>Overdue</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={dueThisWeek} onChange={(e) => setDueThisWeek(e.target.checked)} className="accent-primary" />
            <span>Due this week</span>
          </label>
        </div>
      </Card>

      {view === 'list' ? (
        <Card noPadding>
          <Table
            columns={[
              { key: 'title', label: 'Task', sortable: true },
              { key: 'clientId', label: 'Client', render: (t) => cMap[t.clientId] || '—' },
              { key: 'assignedTo', label: 'Assigned To', render: (t) => mMap[t.assignedTo] || '—' },
              {
                key: 'dueDate',
                label: 'Due Date',
                sortable: true,
                render: (t) => (
                  <span className={`font-mono text-xs ${t.status !== 'Done' && t.dueDate < todayStr ? 'text-danger font-semibold' : 'text-muted'}`}>
                    {t.dueDate}
                  </span>
                ),
              },
              { key: 'priority', label: 'Priority' },
              {
                key: 'status',
                label: 'Status',
                render: (t) => (
                  <select
                    value={t.status}
                    onChange={(e) => handleStatusChange(t.id, e.target.value)}
                    className="h-8 rounded border border-border bg-bg px-2 text-xs"
                  >
                    {taskService.TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                ),
              },
            ]}
            data={tasks}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {taskService.TASK_STATUSES.map((colStatus) => {
            const colTasks = tasks.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData('text/plain');
                  if (id) handleStatusChange(id, colStatus);
                }}
                className="flex min-h-72 flex-col rounded-lg border border-border bg-surface p-3"
              >
                <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
                  <span className="text-xs font-semibold text-text">{colStatus}</span>
                  <span className="rounded-full bg-bg px-2 py-0.5 font-mono text-[11px] text-muted">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                      className="rounded-md border border-border bg-bg p-3 text-xs shadow-[var(--shadow-xs)] cursor-grab active:cursor-grabbing"
                    >
                      <p className="font-semibold text-text">{t.title}</p>
                      <p className="mt-1 text-[11px] text-muted">{cMap[t.clientId] || 'Firm Task'}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-muted">{mMap[t.assignedTo] || '—'}</span>
                        <span
                          className={`font-mono ${
                            t.status !== 'Done' && t.dueDate < todayStr ? 'text-danger font-semibold' : 'text-muted'
                          }`}
                        >
                          {t.dueDate}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TaskModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => setTick((t) => t + 1)}
      />
    </div>
  );
}
