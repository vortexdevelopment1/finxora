import { useMemo, useState } from 'react';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as taskService from '../../../services/taskService';
import * as teamService from '../../../services/teamService';

export default function TaskModal({
  isOpen,
  onClose,
  onCreated,
  defaultClientId = '',
  defaultReturnId = null,
  defaultNoticeId = null,
  defaultTitle = '',
}) {
  const { session } = useAuth();
  const { addToast } = useToast();
  const clients = useMemo(() => clientService.getClients(), []);
  const members = useMemo(() => teamService.getTeamMembers(), []);

  const [title, setTitle] = useState(defaultTitle);
  const [description, setDescription] = useState('');
  const [clientId, setClientId] = useState(defaultClientId);
  const [assignedTo, setAssignedTo] = useState(session?.userId || '');
  const [dueDate, setDueDate] = useState(() =>
    new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [priority, setPriority] = useState('Medium');

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const created = taskService.createTask({
        title,
        description,
        clientId: clientId || null,
        returnId: defaultReturnId,
        noticeId: defaultNoticeId,
        assignedTo,
        dueDate,
        priority,
      });
      addToast({ type: 'success', title: 'Task Created' });
      setTitle('');
      setDescription('');
      onCreated?.(created);
      onClose();
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Task" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Task Title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Collect Form 16 from client"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Client (Optional)"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            options={[
              { value: '', label: 'None / Firm Task' },
              ...clients.map((c) => ({ value: c.id, label: `${c.name} (${c.pan})` })),
            ]}
          />
          <Select
            label="Assign To"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.role})` }))}
          />
          <Input
            label="Due Date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Select
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={taskService.TASK_PRIORITIES}
          />
        </div>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Task notes..."
          className="w-full rounded-md border border-border bg-bg p-2.5 text-xs text-text focus:border-primary focus:outline-none"
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Create Task</Button>
        </div>
      </form>
    </Modal>
  );
}
