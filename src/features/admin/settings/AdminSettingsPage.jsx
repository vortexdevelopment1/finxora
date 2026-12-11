import { useState } from 'react';
import { Settings } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import { useToast } from '../../../contexts/ToastContext';
import * as platformSettingsService from '../../../services/admin/platformSettingsService';

export default function AdminSettingsPage() {
  const { addToast } = useToast();
  const [form, setForm] = useState(() => platformSettingsService.getPlatformSettings());

  const handleSave = (e) => {
    e.preventDefault();
    try {
      const updated = platformSettingsService.updatePlatformSettings(form);
      setForm(updated);
      addToast({
        type: 'success',
        title: 'Platform Settings Saved',
        message: 'Filer session timeout, upload limits, and grace period updated.',
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform Settings"
        subtitle="Global operational defaults read live by Filer & Admin portals"
      />

      <Card title="Security, Limits & Maintenance" actions={<Settings className="h-4 w-4 text-primary" />}>
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid gap-4 sm:grid-cols-4">
            <Input
              label="Session Timeout (Minutes)"
              type="number"
              min="1"
              value={form.sessionTimeoutMinutes}
              onChange={(e) => setForm((p) => ({ ...p, sessionTimeoutMinutes: e.target.value }))}
            />
            <Input
              label="Max Document Upload Size (MB)"
              type="number"
              min="1"
              value={form.maxUploadSizeMb}
              onChange={(e) => setForm((p) => ({ ...p, maxUploadSizeMb: e.target.value }))}
            />
            <Input
              label="Subscription Grace Period (Days)"
              type="number"
              min="0"
              value={form.gracePeriodDays}
              onChange={(e) => setForm((p) => ({ ...p, gracePeriodDays: e.target.value }))}
            />
            <Input
              label="Lead Discount Limit (%)"
              type="number"
              min="0"
              max="100"
              value={form.leadDiscountLimitPct ?? 15}
              onChange={(e) => setForm((p) => ({ ...p, leadDiscountLimitPct: e.target.value }))}
            />
          </div>

          <div className="space-y-2 rounded border border-border bg-bg p-3">
            <label className="flex items-center gap-2 font-medium text-text">
              <input
                type="checkbox"
                checked={Boolean(form.requireApproval)}
                onChange={(e) => setForm((p) => ({ ...p, requireApproval: e.target.checked }))}
              />
              Require second-user approval for sensitive actions (support access, refunds, plan overrides, coupons &gt;30%)
            </label>

            <label className="flex items-center gap-2 font-medium text-text">
              <input
                type="checkbox"
                checked={Boolean(form.maintenanceEnabled)}
                onChange={(e) => setForm((p) => ({ ...p, maintenanceEnabled: e.target.checked }))}
              />
              Show global maintenance banner on Filer portal
            </label>
          </div>

          {form.maintenanceEnabled && (
            <Input
              label="Maintenance Banner Text"
              value={form.maintenanceText}
              onChange={(e) => setForm((p) => ({ ...p, maintenanceText: e.target.value }))}
            />
          )}

          <div className="flex justify-end">
            <AdminCan module="Settings" action="Edit">
              <Button type="submit" size="sm">
                Save Platform Settings
              </Button>
            </AdminCan>
          </div>
        </form>
      </Card>
    </div>
  );
}
