import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { BarChart3, Download, Plus, Settings, Target, Upload } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import Tabs from '../../../components/ui/Tabs';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as leadService from '../../../services/crm/leadService';
import * as clock from '../../../utils/clock';

export default function AdminLeadsPage() {
  const { session } = useAuth();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState('kanban');
  const [stageFilter, setStageFilter] = useState(() => searchParams.get('stage') || '');
  const [overdueOnly] = useState(() => searchParams.get('overdue') === '1');
  const [sourceFilter, setSourceFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const isMarketing = leadService.isMarketingOnly(session);
  const isSalesExec =
    (session?.adminRoles || []).includes('role_sales_exec') &&
    !(session?.adminRoles || []).includes('role_sales_manager') &&
    !(session?.adminRoles || []).includes('role_super_admin');

  const execTargetRow = useMemo(() => {
    if (!isSalesExec || isMarketing) return null;
    const rep = leadService.getCrmReports({ month: clock.nowIso().slice(0, 7) });
    return rep.targetsVsActuals?.[0] || null;
  }, [isSalesExec, isMarketing, tick]);

  const [createOpen, setCreateOpen] = useState(false);
  const [dupMatch, setDupMatch] = useState(null);
  const [dupReason, setDupReason] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);

  const [form, setForm] = useState({
    name: '',
    firmName: '',
    mobile: '',
    email: '',
    city: '',
    state: 'Maharashtra',
    approxClients: '100',
    source: 'Manual',
    planOfInterest: 'Professional',
    notes: '',
  });

  const leads = useMemo(
    () =>
      isMarketing
        ? []
        : leadService.getLeads({
            stage: stageFilter,
            source: sourceFilter,
            region: regionFilter,
            search,
            overdue: overdueOnly,
          }),
    [isMarketing, stageFilter, sourceFilter, regionFilter, search, overdueOnly, tick]
  );

  if (isMarketing) {
    return (
      <EmptyState
        title="Marketing Role – Reports Only"
        description="Marketing users can view Lead-Source and Campaign/UTM reports, but cannot browse individual leads."
        action={
          <Link to={ROUTES.ADMIN.LEADS_REPORTS}>
            <Button size="sm">Open Lead-Source Report</Button>
          </Link>
        }
      />
    );
  }

  const handleCreate = (e, duplicateAction = 'check') => {
    if (e) e.preventDefault();
    try {
      const res = leadService.createLead(form, {
        duplicateAction,
        overrideReason: dupReason,
      });
      if (res.duplicateDetected) {
        setDupMatch(res.existingLead);
        return;
      }
      setDupMatch(null);
      setDupReason('');
      setCreateOpen(false);
      setForm({
        name: '',
        firmName: '',
        mobile: '',
        email: '',
        city: '',
        state: 'Maharashtra',
        approxClients: '100',
        source: 'Manual',
        planOfInterest: 'Professional',
        notes: '',
      });
      setTick((t) => t + 1);
      addToast({
        type: 'success',
        title: res.merged ? `Merged into ${res.lead.id}` : `Created Lead ${res.lead.id}`,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleMoveStage = (leadId, nextStage) => {
    try {
      if (nextStage === 'Lost') {
        const reason = window.prompt('Enter Lost Reason:');
        if (!reason) return;
        leadService.updateLeadStage(leadId, 'Lost', { lostReason: reason });
      } else {
        leadService.updateLeadStage(leadId, nextStage);
      }
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Moved to ${nextStage}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleDownloadTemplate = () => {
    const csv = 'name,firmName,mobile,email,city,state,approxClients,planOfInterest\nCA Demo,Demo & Associates,9876500001,demo@firm.in,Pune,Maharashtra,200,Professional\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finxora-leads-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'csv') {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (res) => setImportRows(leadService.validateLeadImportRows(res.data || [])),
      });
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const wb = XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws);
        setImportRows(leadService.validateLeadImportRows(json));
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleConfirmImport = () => {
    const res = leadService.importValidLeadRows(importRows, { duplicateAction: 'merge' });
    setImportOpen(false);
    setImportRows([]);
    setTick((t) => t + 1);
    addToast({
      type: 'success',
      title: `Imported ${res.imported} leads (${res.merged} merged)`,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="CRM & Sales Pipeline"
        subtitle="Capture, deduplicate, assign, and convert CA firm leads"
        actions={
          <div className="flex flex-wrap gap-2">
            <AdminCan module="Leads" action="Create">
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Bulk Import
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add Lead
              </Button>
            </AdminCan>
            <Link to={ROUTES.ADMIN.LEADS_REPORTS}>
              <Button size="sm" variant="outline">
                <BarChart3 className="h-3.5 w-3.5" />
                Reports
              </Button>
            </Link>
            <Link to={ROUTES.ADMIN.LEADS_TARGETS}>
              <Button size="sm" variant="outline">
                <Target className="h-3.5 w-3.5" />
                Targets
              </Button>
            </Link>
            <Link to={ROUTES.ADMIN.LEADS_SETTINGS}>
              <Button size="sm" variant="outline">
                <Settings className="h-3.5 w-3.5" />
                Assignment Rules
              </Button>
            </Link>
          </div>
        }
      />

      {execTargetRow && (
        <Card title="My Monthly Sales Targets (Read-Only)">
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            {[
              { label: 'Contacted', a: execTargetRow.actual.leadsContacted, t: execTargetRow.target.leadsContacted },
              { label: 'Demos Done', a: execTargetRow.actual.demosDone, t: execTargetRow.target.demosDone },
              { label: 'Deals Won', a: execTargetRow.actual.dealsWon, t: execTargetRow.target.dealsWon },
              { label: 'Revenue Won (₹)', a: execTargetRow.actual.revenueWon, t: execTargetRow.target.revenueWon },
            ].map((m) => {
              const pct = m.t > 0 ? Math.min(100, Math.round((m.a / m.t) * 100)) : 0;
              return (
                <div key={m.label} className="rounded border border-border bg-bg p-2.5">
                  <div className="flex justify-between">
                    <span className="text-muted">{m.label}</span>
                    <span className="font-mono font-semibold">{m.a} / {m.t} ({pct}%)</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'kanban', label: 'Pipeline Kanban' },
            { id: 'list', label: 'List View' },
          ]}
          activeTab={viewMode}
          onChange={setViewMode}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Search firm, contact, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-48 rounded border border-border bg-surface px-2.5 text-xs"
          />
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-9 rounded border border-border bg-surface px-2 text-xs"
          >
            <option value="">All Stages</option>
            {leadService.LEAD_STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 rounded border border-border bg-surface px-2 text-xs"
          >
            <option value="">All Sources</option>
            {leadService.LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="h-9 rounded border border-border bg-surface px-2 text-xs"
          >
            <option value="">All Regions</option>
            {leadService.LEAD_REGIONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'kanban' ? (
        <div className="flex items-start gap-3 overflow-x-auto pb-3">
          {leadService.LEAD_STAGES.map((stage) => {
            const colLeads = leads.filter((l) => l.stage === stage);
            return (
              <div key={stage} className="w-64 shrink-0 rounded-lg border border-border bg-surface p-3 shadow-[var(--shadow-xs)]">
                <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2 text-xs font-semibold">
                  <span className="truncate">{stage}</span>
                  <span className="rounded bg-bg px-2 py-0.5 font-mono text-[11px] text-muted">
                    {colLeads.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colLeads.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-muted">No leads</p>
                  ) : (
                    colLeads.map((l) => (
                      <div key={l.id} className="rounded-md border border-border bg-bg p-2.5 text-xs space-y-1">
                        <Link to={`/admin/leads/${l.id}`} className="font-semibold text-primary hover:underline block truncate">
                          {l.firmName}
                        </Link>
                        <div className="text-[11px] text-text truncate">{l.name}</div>
                        <div className="text-[10px] text-muted truncate">
                          {l.source} • {l.region} • {l.planOfInterest}
                        </div>
                        <div className="text-[10px] text-muted truncate">Owner: {l.ownerName}</div>
                        <AdminCan module="Leads" action="Edit">
                          <select
                            value={l.stage}
                            onChange={(e) => handleMoveStage(l.id, e.target.value)}
                            className="mt-1 h-7 w-full rounded border border-border bg-surface px-1.5 text-[11px]"
                          >
                            {leadService.LEAD_STAGES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </AdminCan>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card noPadding>
          <Table
            columns={[
              {
                key: 'id',
                label: 'ID',
                render: (l) => (
                  <Link to={`/admin/leads/${l.id}`} className="font-mono font-semibold text-primary hover:underline">
                    {l.id}
                  </Link>
                ),
              },
              { key: 'firmName', label: 'Firm' },
              { key: 'name', label: 'Contact' },
              { key: 'source', label: 'Source' },
              { key: 'region', label: 'Region' },
              { key: 'planOfInterest', label: 'Plan' },
              { key: 'stage', label: 'Stage' },
              { key: 'ownerName', label: 'Owner' },
            ]}
            data={leads}
            emptyMessage="No leads match your filters."
          />
        </Card>
      )}

      <Modal isOpen={createOpen} onClose={() => { setCreateOpen(false); setDupMatch(null); }} title="Add New Lead" size="lg">
        {dupMatch ? (
          <div className="space-y-3 text-xs">
            <div className="rounded border border-warning/40 bg-warning/10 p-3">
              <div className="font-semibold text-warning">Possible Duplicate Detected</div>
              <p className="mt-1 text-text">
                Existing lead <strong>{dupMatch.id}</strong>: {dupMatch.firmName} ({dupMatch.name}, {dupMatch.email}, {dupMatch.mobile}) — Stage: <strong>{dupMatch.stage}</strong>
              </p>
            </div>
            <Input
              label="Reason (Required only if creating anyway)"
              value={dupReason}
              onChange={(e) => setDupReason(e.target.value)}
              placeholder="Separate branch office"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDupMatch(null)}>
                Back
              </Button>
              <Button variant="outline" onClick={() => handleCreate(null, 'create_anyway')}>
                Create Anyway
              </Button>
              <Button onClick={() => handleCreate(null, 'merge')}>
                Merge into Existing
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => handleCreate(e, 'check')} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Contact Name" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
              <Input label="Firm Name" required value={form.firmName} onChange={(e) => setForm((p) => ({ ...p, firmName: e.target.value }))} />
              <Input label="Mobile" value={form.mobile} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} />
              <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
              <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
              <Input label="State" value={form.state} onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))} />
              <Select label="Source" value={form.source} onChange={(e) => setForm((p) => ({ ...p, source: e.target.value }))} options={leadService.LEAD_SOURCES} />
              <Select label="Plan of Interest" value={form.planOfInterest} onChange={(e) => setForm((p) => ({ ...p, planOfInterest: e.target.value }))} options={['Solo', 'Professional', 'Enterprise']} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">Save Lead</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={importOpen} onClose={() => setImportOpen(false)} title="Bulk Import Leads (CSV / XLSX)" size="lg">
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <input type="file" accept=".csv,.xlsx" onChange={(e) => handleFileUpload(e.target.files?.[0])} />
            <Button size="sm" variant="outline" onClick={handleDownloadTemplate}>
              <Download className="h-3.5 w-3.5" />
              Download Template
            </Button>
          </div>
          {importRows.length > 0 && (
            <div className="max-h-60 overflow-auto rounded border border-border">
              <Table
                columns={[
                  { key: 'rowNumber', label: '#' },
                  { key: 'firm', label: 'Firm', render: (r) => r.data.firmName },
                  { key: 'name', label: 'Contact', render: (r) => r.data.name },
                  {
                    key: 'status',
                    label: 'Validation',
                    render: (r) =>
                      !r.valid ? (
                        <span className="text-danger">{r.errors.join(', ')}</span>
                      ) : r.duplicate ? (
                        <span className="text-warning">Duplicate ({r.duplicate.id}) – will merge</span>
                      ) : (
                        <span className="text-success">Valid</span>
                      ),
                  },
                ]}
                data={importRows}
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmImport} disabled={importRows.filter((r) => r.valid).length === 0}>
              Import Valid Rows
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
