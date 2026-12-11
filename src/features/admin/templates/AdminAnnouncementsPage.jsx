import { useMemo, useState } from 'react';
import { Megaphone, Trash2 } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as adminTemplateService from '../../../services/admin/adminTemplateService';
import * as db from '../../../services/db';

export default function AdminAnnouncementsPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);

  const tenants = useMemo(() => db.get('tenants', []), []);
  const announcements = useMemo(() => adminTemplateService.getAnnouncements(), [tick]);

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [form, setForm] = useState(() => ({
    title: '',
    message: '',
    severity: 'info',
    audienceType: 'all',
    audiencePlan: 'Trial',
    audienceTenantId: tenants[0]?.id || '',
    startDate: today,
    endDate: '2027-12-31',
    dismissible: true,
  }));

  const handleCreate = (e) => {
    e.preventDefault();
    try {
      adminTemplateService.createAnnouncement({
        title: form.title,
        message: form.message,
        severity: form.severity,
        audienceType: form.audienceType,
        audiencePlans: form.audienceType === 'plan' ? [form.audiencePlan] : [],
        audienceTenantIds: form.audienceType === 'tenants' ? [form.audienceTenantId] : [],
        startDate: form.startDate,
        endDate: form.endDate,
        dismissible: form.dismissible,
      });
      setForm((p) => ({ ...p, title: '', message: '' }));
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Announcement published' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleDelete = (id) => {
    try {
      adminTemplateService.deleteAnnouncement(id);
      setTick((t) => t + 1);
      addToast({ type: 'info', title: 'Announcement removed' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform Announcements"
        subtitle="Publish targeted banners to Filer portals by plan, firm, and active date range"
      />

      <AdminCan module="Templates & Announcements" action="Create">
        <Card title="Publish New Announcement" actions={<Megaphone className="h-4 w-4 text-primary" />}>
          <form onSubmit={handleCreate} className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label="Title"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="CBDT Portal Maintenance Notice"
            />
            <Select
              label="Severity"
              value={form.severity}
              onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value }))}
              options={['info', 'warning', 'danger']}
            />
            <Select
              label="Audience"
              value={form.audienceType}
              onChange={(e) => setForm((p) => ({ ...p, audienceType: e.target.value }))}
              options={[
                { value: 'all', label: 'All Filers' },
                { value: 'plan', label: 'Specific Plan' },
                { value: 'tenants', label: 'Specific Firm' },
              ]}
            />
            {form.audienceType === 'plan' && (
              <Select
                label="Target Plan"
                value={form.audiencePlan}
                onChange={(e) => setForm((p) => ({ ...p, audiencePlan: e.target.value }))}
                options={['Trial', 'Solo', 'Professional', 'Enterprise']}
              />
            )}
            {form.audienceType === 'tenants' && (
              <Select
                label="Target Firm"
                value={form.audienceTenantId}
                onChange={(e) => setForm((p) => ({ ...p, audienceTenantId: e.target.value }))}
                options={tenants.map((t) => ({ value: t.id, label: t.firmName }))}
              />
            )}
            <Input
              label="Start Date"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
            />
            <Input
              label="End Date"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <Input
                label="Message"
                required
                value={form.message}
                onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                placeholder="E-filing gateway will be down between 01:00 and 03:00 IST."
              />
            </div>
            <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
              <label className="flex items-center gap-2 text-xs text-text">
                <input
                  type="checkbox"
                  checked={form.dismissible}
                  onChange={(e) => setForm((p) => ({ ...p, dismissible: e.target.checked }))}
                />
                Allow users to dismiss banner
              </label>
              <Button type="submit" size="sm">
                Publish Announcement
              </Button>
            </div>
          </form>
        </Card>
      </AdminCan>

      <Card title="Active & Scheduled Announcements" noPadding>
        <Table
          columns={[
            { key: 'title', label: 'Title' },
            { key: 'severity', label: 'Severity' },
            {
              key: 'audience',
              label: 'Audience',
              render: (a) =>
                a.audienceType === 'plan'
                  ? `Plan: ${(a.audiencePlans || []).join(', ')}`
                  : a.audienceType === 'tenants'
                    ? `Firm: ${(a.audienceTenantIds || []).join(', ')}`
                    : 'All Filers',
            },
            {
              key: 'dates',
              label: 'Window',
              render: (a) => <span className="font-mono text-xs">{a.startDate} → {a.endDate}</span>,
            },
            {
              key: 'actions',
              label: 'Action',
              render: (a) => (
                <AdminCan module="Templates & Announcements" action="Delete">
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(a.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </AdminCan>
              ),
            },
          ]}
          data={announcements}
          emptyMessage="No announcements published yet."
        />
      </Card>
    </div>
  );
}
