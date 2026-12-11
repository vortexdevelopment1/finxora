import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import { useToast } from '../../../contexts/ToastContext';
import * as db from '../../../services/db';
import * as ticketService from '../../../services/support/ticketService';

export default function AdminTicketSettingsPage() {
  const { addToast } = useToast();
  const [rules, setRules] = useState(() => ticketService.getAssignmentRules());
  const [sla, setSla] = useState(() => ticketService.getSlaPolicies());
  const [replies, setReplies] = useState(() => ticketService.getSavedReplies());

  const [newRule, setNewRule] = useState({
    name: '',
    category: '',
    priority: '',
    plan: '',
    team: 'L1',
    method: 'round_robin',
  });
  const [newReply, setNewReply] = useState({ title: '', body: '' });

  const moveRule = (idx, dir) => {
    const next = [...rules];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setRules(next);
    ticketService.saveAssignmentRules(next);
  };

  const handleAddRule = (e) => {
    e.preventDefault();
    const next = [
      { id: db.generateId('rule'), ...newRule, name: newRule.name || 'Custom Rule', enabled: true },
      ...rules,
    ];
    setRules(next);
    ticketService.saveAssignmentRules(next);
    setNewRule({ name: '', category: '', priority: '', plan: '', team: 'L1', method: 'round_robin' });
    addToast({ type: 'success', title: 'Assignment rule added' });
  };

  const handleDeleteRule = (id) => {
    const next = rules.filter((r) => r.id !== id);
    setRules(next);
    ticketService.saveAssignmentRules(next);
  };

  const handleSaveSla = (e) => {
    e.preventDefault();
    ticketService.saveSlaPolicies(sla);
    addToast({ type: 'success', title: 'SLA policies updated' });
  };

  const handleAddSavedReply = (e) => {
    e.preventDefault();
    try {
      const next = ticketService.saveSavedReply(newReply);
      setReplies(next);
      setNewReply({ title: '', body: '' });
      addToast({ type: 'success', title: 'Saved reply added' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support SLA, Assignment Rules & Saved Replies"
        subtitle="Configure ordered auto-assignment, priority SLA targets, and canned agent responses"
      />

      <Card title="Assignment Rules (Top-to-Bottom Order)">
        <div className="space-y-2 text-xs">
          {rules.map((r, idx) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-bg px-3 py-2"
            >
              <div>
                <div className="font-semibold text-text">
                  #{idx + 1} {r.name}
                </div>
                <div className="text-[11px] text-muted">
                  Match: Category={r.category || 'Any'} • Priority={r.priority || 'Any'} • Plan={r.plan || 'Any'} → Team{' '}
                  <strong>{r.team}</strong> ({r.method})
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => moveRule(idx, -1)}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => moveRule(idx, 1)}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDeleteRule(r.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <AdminCan module="Tickets" action="Edit">
          <form onSubmit={handleAddRule} className="mt-4 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-6">
            <Input
              label="Rule Name"
              value={newRule.name}
              onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))}
              placeholder="VIP Tax Rule"
            />
            <Select
              label="Category"
              value={newRule.category}
              onChange={(e) => setNewRule((p) => ({ ...p, category: e.target.value }))}
              options={[{ value: '', label: 'Any' }, ...ticketService.TICKET_CATEGORIES]}
            />
            <Select
              label="Priority"
              value={newRule.priority}
              onChange={(e) => setNewRule((p) => ({ ...p, priority: e.target.value }))}
              options={[{ value: '', label: 'Any' }, ...ticketService.TICKET_PRIORITIES]}
            />
            <Select
              label="Team"
              value={newRule.team}
              onChange={(e) => setNewRule((p) => ({ ...p, team: e.target.value }))}
              options={ticketService.SUPPORT_TEAMS}
            />
            <Select
              label="Method"
              value={newRule.method}
              onChange={(e) => setNewRule((p) => ({ ...p, method: e.target.value }))}
              options={[
                { value: 'round_robin', label: 'Round-Robin' },
                { value: 'least_open', label: 'Least Open' },
              ]}
            />
            <div className="flex items-end">
              <Button type="submit" size="sm" fullWidth>
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </Button>
            </div>
          </form>
        </AdminCan>
      </Card>

      <Card title="SLA Policies (Hours)">
        <form onSubmit={handleSaveSla} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ticketService.TICKET_PRIORITIES.map((prio) => (
              <div key={prio} className="rounded border border-border bg-bg p-3 space-y-2">
                <div className="font-semibold text-text">{prio}</div>
                <Input
                  label="First Response (hrs)"
                  type="number"
                  min="1"
                  value={sla[prio]?.firstResponseHours ?? 4}
                  onChange={(e) =>
                    setSla((p) => ({
                      ...p,
                      [prio]: { ...p[prio], firstResponseHours: Number(e.target.value) || 1 },
                    }))
                  }
                />
                <Input
                  label="Resolution (hrs)"
                  type="number"
                  min="1"
                  value={sla[prio]?.resolutionHours ?? 24}
                  onChange={(e) =>
                    setSla((p) => ({
                      ...p,
                      [prio]: { ...p[prio], resolutionHours: Number(e.target.value) || 1 },
                    }))
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <AdminCan module="Tickets" action="Edit">
              <Button type="submit" size="sm">
                Save SLA Policies
              </Button>
            </AdminCan>
          </div>
        </form>
      </Card>

      <Card title="Saved Reply Templates">
        <div className="space-y-2 text-xs">
          {replies.map((sr) => (
            <div key={sr.id} className="flex items-start justify-between rounded border border-border bg-bg p-2.5">
              <div>
                <div className="font-semibold text-text">{sr.title}</div>
                <div className="text-muted">{sr.body}</div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReplies(ticketService.deleteSavedReply(sr.id))}
              >
                <Trash2 className="h-3.5 w-3.5 text-danger" />
              </Button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddSavedReply} className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
          <Input
            label="Template Title"
            value={newReply.title}
            onChange={(e) => setNewReply((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Form 16 Import Tip"
          />
          <Input
            label="Body (supports {{firmName}}, {{ticketId}}, {{agentName}})"
            value={newReply.body}
            onChange={(e) => setNewReply((p) => ({ ...p, body: e.target.value }))}
          />
          <Button type="submit" size="sm">
            Add Saved Reply
          </Button>
        </form>
      </Card>
    </div>
  );
}
