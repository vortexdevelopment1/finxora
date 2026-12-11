import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import { useToast } from '../../../contexts/ToastContext';
import * as leadService from '../../../services/crm/leadService';
import * as db from '../../../services/db';

export default function AdminLeadSettingsPage() {
  const { addToast } = useToast();
  const [rules, setRules] = useState(() => leadService.getLeadAssignmentRules());
  const [newRule, setNewRule] = useState({
    name: '',
    source: '',
    region: '',
    planOfInterest: '',
    team: 'Sales',
    method: 'round_robin',
  });

  const saveAll = (next) => {
    try {
      leadService.saveLeadAssignmentRules(next);
      setRules(next);
      addToast({ type: 'success', title: 'Lead assignment rules saved' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const moveRule = (idx, dir) => {
    const next = [...rules];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    saveAll(next);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    saveAll([
      { id: db.generateId('lrule'), ...newRule, name: newRule.name || 'Custom Lead Rule', enabled: true },
      ...rules,
    ]);
    setNewRule({ name: '', source: '', region: '', planOfInterest: '', team: 'Sales', method: 'round_robin' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="CRM Lead Assignment Rules"
        subtitle="Ordered auto-assignment rules (editable by Super Admin & Sales Manager)"
      />

      <Card title="Ordered Assignment Rules">
        <div className="space-y-2 text-xs">
          {rules.map((r, idx) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-bg px-3 py-2">
              <div>
                <div className="font-semibold text-text">#{idx + 1} {r.name}</div>
                <div className="text-[11px] text-muted">
                  Source={r.source || 'Any'} • Region={r.region || 'Any'} • Plan={r.planOfInterest || 'Any'} → Team <strong>{r.team}</strong> ({r.method})
                </div>
              </div>
              <AdminCan module="Leads" action="Edit">
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => moveRule(idx, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => moveRule(idx, 1)}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => saveAll(rules.filter((x) => x.id !== r.id))}>
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </AdminCan>
            </div>
          ))}
        </div>

        <AdminCan module="Leads" action="Edit">
          <form onSubmit={handleAdd} className="mt-4 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-6">
            <Input label="Rule Name" value={newRule.name} onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))} placeholder="West Region Demo" />
            <Select label="Source" value={newRule.source} onChange={(e) => setNewRule((p) => ({ ...p, source: e.target.value }))} options={[{ value: '', label: 'Any' }, ...leadService.LEAD_SOURCES]} />
            <Select label="Region" value={newRule.region} onChange={(e) => setNewRule((p) => ({ ...p, region: e.target.value }))} options={[{ value: '', label: 'Any' }, ...leadService.LEAD_REGIONS]} />
            <Select label="Plan" value={newRule.planOfInterest} onChange={(e) => setNewRule((p) => ({ ...p, planOfInterest: e.target.value }))} options={[{ value: '', label: 'Any' }, 'Solo', 'Professional', 'Enterprise']} />
            <Select label="Method" value={newRule.method} onChange={(e) => setNewRule((p) => ({ ...p, method: e.target.value }))} options={[{ value: 'round_robin', label: 'Round-Robin' }, { value: 'least_open', label: 'Least Open' }]} />
            <div className="flex items-end">
              <Button type="submit" size="sm" fullWidth>
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </Button>
            </div>
          </form>
        </AdminCan>
      </Card>
    </div>
  );
}
