import { useMemo, useState } from 'react';
import { Copy, Save } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import { useToast } from '../../../contexts/ToastContext';
import * as leadService from '../../../services/crm/leadService';
import * as db from '../../../services/db';
import * as clock from '../../../utils/clock';

export default function AdminLeadTargetsPage() {
  const { addToast } = useToast();
  const [month, setMonth] = useState(() => clock.nowIso().slice(0, 7));
  const [tick, setTick] = useState(0);

  const execs = useMemo(
    () =>
      db
        .get('users', [])
        .filter((u) => u.portal === 'admin' && (u.adminRoles || []).includes('role_sales_exec')),
    []
  );

  const [draft, setDraft] = useState(() => leadService.getMonthlyTargets(month));

  const handleMonthChange = (nextMonth) => {
    setMonth(nextMonth);
    setDraft(leadService.getMonthlyTargets(nextMonth));
  };

  const getRow = (execId) => ({
    ...leadService.DEFAULT_EXEC_TARGET,
    ...(draft[execId] || {}),
  });

  const updateField = (execId, field, value) => {
    setDraft((prev) => ({
      ...prev,
      [execId]: {
        ...leadService.DEFAULT_EXEC_TARGET,
        ...(prev[execId] || {}),
        [field]: Math.max(0, Number(value) || 0),
      },
    }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      leadService.saveMonthlyTargets(month, draft);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Saved targets for ${month}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleCopyLastMonth = () => {
    try {
      const copied = leadService.copyLastMonthTargets(month);
      setDraft(copied);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Copied last month's targets to ${month}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5" key={tick}>
      <PageHeader
        title="Sales Executive Monthly Targets"
        subtitle="Set monthly outreach, demo, conversion, and revenue targets per sales executive"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="h-9 rounded border border-border bg-surface px-2.5 text-xs"
            />
            <AdminCan module="Leads" action="Edit">
              <Button size="sm" variant="outline" onClick={handleCopyLastMonth}>
                <Copy className="h-3.5 w-3.5" />
                Copy Last Month
              </Button>
            </AdminCan>
          </div>
        }
      />

      <Card>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-[11px] uppercase text-muted">
                <tr>
                  <th className="py-2 pr-3">Sales Executive</th>
                  <th className="py-2 px-2">Leads Contacted</th>
                  <th className="py-2 px-2">Demos Done</th>
                  <th className="py-2 px-2">Deals Won</th>
                  <th className="py-2 px-2">Revenue Won (₹)</th>
                  <th className="py-2 pl-2">Daily Follow-ups</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {execs.map((exec) => {
                  const row = getRow(exec.id);
                  return (
                    <tr key={exec.id}>
                      <td className="py-2.5 pr-3 font-medium text-text">{exec.name}</td>
                      {['leadsContacted', 'demosDone', 'dealsWon', 'revenueWon', 'dailyFollowUpTarget'].map(
                        (field) => (
                          <td key={field} className="py-2 px-2">
                            <input
                              type="number"
                              min="0"
                              value={row[field]}
                              onChange={(e) => updateField(exec.id, field, e.target.value)}
                              className="h-8 w-24 rounded border border-border bg-surface px-2 font-mono text-xs"
                            />
                          </td>
                        )
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <AdminCan module="Leads" action="Edit">
              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" />
                Save Targets
              </Button>
            </AdminCan>
          </div>
        </form>
      </Card>
    </div>
  );
}
