import { useMemo, useState } from 'react';
import { AlertTriangle, History, RotateCcw } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as adminTemplateService from '../../../services/admin/adminTemplateService';

export default function AdminTemplatesPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const templates = useMemo(() => adminTemplateService.getTemplates(), [tick]);

  const [selectedId, setSelectedId] = useState(() => templates[0]?.id || 'return_filed');
  const active = useMemo(
    () => adminTemplateService.getActiveTemplate(selectedId) || templates[0],
    [selectedId, templates, tick]
  );

  const [channel, setChannel] = useState(active?.channel || 'Both');
  const [subject, setSubject] = useState(active?.subject || '');
  const [body, setBody] = useState(active?.body || '');
  const [note, setNote] = useState('');

  const handleSelectTemplate = (id) => {
    setSelectedId(id);
    const tpl = adminTemplateService.getActiveTemplate(id);
    if (tpl) {
      setChannel(tpl.channel || 'Both');
      setSubject(tpl.subject || '');
      setBody(tpl.body || '');
      setNote('');
    }
  };

  const preview = useMemo(
    () => adminTemplateService.previewTemplate({ subject, body }),
    [subject, body]
  );

  const handleInsertChip = (varName) => {
    setBody((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}{{${varName}}}`);
  };

  const handleSave = (e) => {
    e.preventDefault();
    try {
      adminTemplateService.updateTemplate(active.id, { channel, subject, body, note });
      setNote('');
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Saved ${active.name} (new version created)` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleRestore = (version) => {
    try {
      const restored = adminTemplateService.restoreTemplateVersion(active.id, version);
      setChannel(restored.channel);
      setSubject(restored.subject);
      setBody(restored.body);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Restored ${active.name} to v${version}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Messaging Templates"
        subtitle="Edit email & WhatsApp templates used by Filer messaging, with live preview and version restore"
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card title="Templates" className="lg:col-span-4" noPadding>
          <div className="divide-y divide-border">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTemplate(t.id)}
                className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs transition ${
                  t.id === active?.id ? 'bg-primary-soft/60 font-semibold text-primary' : 'hover:bg-bg'
                }`}
              >
                <div>
                  <div>{t.name}</div>
                  <div className="font-mono text-[11px] text-muted">{t.id}</div>
                </div>
                <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted">
                  v{t.currentVersion}
                </span>
              </button>
            ))}
          </div>
        </Card>

        <div className="space-y-5 lg:col-span-8">
          <Card title={`Edit: ${active?.name} (v${active?.currentVersion})`}>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  options={['Both', 'Email', 'WhatsApp']}
                />
                <Input
                  label="Version Note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Updated wording for AY 2026-27"
                />
              </div>
              <Input
                label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-text">Body</span>
                  <div className="flex flex-wrap gap-1">
                    {adminTemplateService.TEMPLATE_VARIABLES.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => handleInsertChip(v)}
                        className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[11px] text-primary hover:bg-primary-soft"
                      >
                        {`{{${v}}}`}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded border border-border bg-surface p-2.5 text-xs text-text focus:border-primary focus:outline-none"
                />
              </div>

              {preview.unknownVariables.length > 0 && (
                <div className="flex items-center gap-2 rounded border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Unknown variable(s) detected:{' '}
                    <strong className="font-mono">
                      {preview.unknownVariables.map((v) => `{{${v}}}`).join(', ')}
                    </strong>
                  </span>
                </div>
              )}

              <div className="rounded border border-border bg-bg p-3">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Live Sample Preview
                </div>
                <div className="font-semibold text-text">{preview.subject}</div>
                <div className="mt-1 text-muted">{preview.body}</div>
              </div>

              <div className="flex justify-end">
                <AdminCan module="Templates & Announcements" action="Edit">
                  <Button type="submit" size="sm">
                    Save New Version
                  </Button>
                </AdminCan>
              </div>
            </form>
          </Card>

          <Card
            title="Version History"
            actions={<History className="h-4 w-4 text-muted" />}
            noPadding
          >
            <Table
              columns={[
                { key: 'version', label: 'Ver', render: (v) => <span className="font-mono">v{v.version}</span> },
                { key: 'editedBy', label: 'Edited By' },
                { key: 'note', label: 'Note' },
                {
                  key: 'editedAt',
                  label: 'Date',
                  render: (v) => <span className="font-mono text-xs">{v.editedAt.slice(0, 16).replace('T', ' ')}</span>,
                },
                {
                  key: 'action',
                  label: 'Restore',
                  render: (v) =>
                    v.version === active?.currentVersion ? (
                      <span className="text-xs font-medium text-success">Active</span>
                    ) : (
                      <AdminCan module="Templates & Announcements" action="Edit">
                        <Button size="sm" variant="ghost" onClick={() => handleRestore(v.version)}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                      </AdminCan>
                    ),
                },
              ]}
              data={active?.versions || []}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
