import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Mail,
  Phone,
  Plus,
  Tag,
  UserCheck,
  Video,
} from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Tabs from '../../../components/ui/Tabs';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as leadService from '../../../services/crm/leadService';
import * as db from '../../../services/db';

export default function AdminLeadDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [actionTab, setActionTab] = useState('call');

  // Call & Meeting / Note
  const [callForm, setCallForm] = useState({ outcome: 'Connected', duration: '10 mins', notes: '' });
  const [meetingForm, setMeetingForm] = useState({ summary: 'Product walkthrough', duration: '30 mins', notes: '' });
  const [note, setNote] = useState('');
  const [followUp, setFollowUp] = useState('');

  // Messaging
  const [msgForm, setMsgForm] = useState({ channel: 'Email', templateId: 'lead_intro', customBody: '' });

  // Demo
  const [demoForm, setDemoForm] = useState(() => ({
    demoAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    durationMinutes: '30',
    meetingLink: 'https://meet.finxora.in/demo',
  }));

  // Offer
  const [offerForm, setOfferForm] = useState({ plan: 'Professional', discountPct: '10', notes: '' });

  // Convert Modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertResult, setConvertResult] = useState(null);
  const [convertForm, setConvertForm] = useState({
    firmName: '',
    ownerName: '',
    email: '',
    mobile: '',
    state: 'Maharashtra',
    gstin: '',
    plan: 'Professional',
    offerPrice: '',
  });

  const lead = useMemo(() => leadService.getLeadById(id), [id, tick]);
  const salesExecs = useMemo(
    () =>
      db
        .get('users', [])
        .filter(
          (u) =>
            u.portal === 'admin' &&
            u.status !== 'Deactivated' &&
            (u.adminRoles || []).some((r) => ['role_sales_exec', 'role_sales_manager'].includes(r))
        ),
    []
  );

  if (!lead) {
    return (
      <EmptyState
        title="Lead not found"
        action={
          <Link to={ROUTES.ADMIN.LEADS}>
            <Button size="sm" variant="outline">
              Back to Leads
            </Button>
          </Link>
        }
      />
    );
  }

  const canShowConvert = ['Won', 'Negotiation'].includes(lead.stage) && !lead.wonTenantId;

  const handleStageChange = (nextStage) => {
    try {
      let lostReason = '';
      if (nextStage === 'Lost') {
        lostReason = window.prompt('Lost reason (required):') || '';
        if (!lostReason.trim()) return;
      }
      leadService.updateLeadStage(lead.id, nextStage, { lostReason });
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Stage updated to ${nextStage}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleReassign = (ownerId) => {
    try {
      leadService.reassignLead(lead.id, ownerId);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Lead reassigned' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleLogCall = (e) => {
    e.preventDefault();
    try {
      leadService.logLeadCall(lead.id, callForm);
      setCallForm((p) => ({ ...p, notes: '' }));
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Call logged' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleLogMeeting = (e) => {
    e.preventDefault();
    try {
      leadService.logLeadMeeting(lead.id, meetingForm);
      setMeetingForm((p) => ({ ...p, notes: '' }));
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Meeting logged' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleAddNote = (e) => {
    e.preventDefault();
    try {
      leadService.addLeadActivity(lead.id, { note, nextFollowUpAt: followUp || null });
      setNote('');
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Note & follow-up saved' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    try {
      leadService.sendLeadMessage(lead.id, {
        channel: msgForm.channel,
        templateId: msgForm.templateId,
        customBody: msgForm.customBody.trim() || null,
      });
      setMsgForm((p) => ({ ...p, customBody: '' }));
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `${msgForm.channel} sent & logged` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleScheduleDemo = (e) => {
    e.preventDefault();
    try {
      leadService.scheduleLeadDemo(lead.id, demoForm);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Demo scheduled & invite sent' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleDownloadIcs = () => {
    try {
      const ics = leadService.generateDemoIcs(lead);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finxora-demo-${lead.id}.ics`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleCreateOffer = (e) => {
    e.preventDefault();
    try {
      const updated = leadService.createLeadOffer(lead.id, offerForm);
      setTick((t) => t + 1);
      addToast({
        type: updated.offer?.status === 'Pending approval' ? 'info' : 'success',
        title:
          updated.offer?.status === 'Pending approval'
            ? 'Discount sent to Sales Manager for approval'
            : 'Offer approved & saved',
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const openConvertModal = () => {
    setConvertResult(null);
    setConvertForm({
      firmName: lead.firmName,
      ownerName: lead.name,
      email: lead.email,
      mobile: lead.mobile,
      state: lead.state || 'Maharashtra',
      gstin: '',
      plan: lead.offer?.plan || lead.planOfInterest || 'Professional',
      offerPrice: lead.offer?.status === 'Approved' ? String(lead.offer.offerPrice) : '',
    });
    setConvertOpen(true);
  };

  const handleConvert = (e) => {
    e.preventDefault();
    try {
      const res = leadService.convertLeadToCustomer(lead.id, convertForm);
      setConvertResult(res);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Converted to ${res.tenant.firmName}` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Conversion Blocked', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <Link to={ROUTES.ADMIN.LEADS} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Pipeline
      </Link>

      <PageHeader
        title={`${lead.id} – ${lead.firmName}`}
        subtitle={`${lead.name} • ${lead.email} • ${lead.mobile} • ${lead.city}, ${lead.state} (${lead.region})`}
        actions={
          canShowConvert && (
            <AdminCan module="Leads" action="Edit">
              <Button size="sm" onClick={openConvertModal}>
                <UserCheck className="h-3.5 w-3.5" />
                Convert to Filer Account
              </Button>
            </AdminCan>
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <Tabs
              tabs={[
                { id: 'call', label: 'Log Call' },
                { id: 'meeting', label: 'Meeting / Note' },
                { id: 'message', label: 'Email / WhatsApp' },
                { id: 'demo', label: 'Schedule Demo' },
                { id: 'offer', label: 'Offer & Discount' },
              ]}
              activeTab={actionTab}
              onChange={setActionTab}
            />

            <div className="mt-4 text-xs">
              {actionTab === 'call' && (
                <form onSubmit={handleLogCall} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="Call Outcome"
                      value={callForm.outcome}
                      onChange={(e) => setCallForm((p) => ({ ...p, outcome: e.target.value }))}
                      options={leadService.CALL_OUTCOMES}
                    />
                    <Input
                      label="Duration"
                      value={callForm.duration}
                      onChange={(e) => setCallForm((p) => ({ ...p, duration: e.target.value }))}
                    />
                  </div>
                  <Input
                    label="Call Notes"
                    value={callForm.notes}
                    onChange={(e) => setCallForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Summary of conversation..."
                  />
                  <Button type="submit" size="sm">
                    <Phone className="h-3.5 w-3.5" />
                    Log Call
                  </Button>
                </form>
              )}

              {actionTab === 'meeting' && (
                <div className="space-y-4">
                  <form onSubmit={handleLogMeeting} className="space-y-3 border-b border-border pb-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Meeting Summary"
                        value={meetingForm.summary}
                        onChange={(e) => setMeetingForm((p) => ({ ...p, summary: e.target.value }))}
                      />
                      <Input
                        label="Duration"
                        value={meetingForm.duration}
                        onChange={(e) => setMeetingForm((p) => ({ ...p, duration: e.target.value }))}
                      />
                    </div>
                    <Input
                      label="Meeting Notes"
                      value={meetingForm.notes}
                      onChange={(e) => setMeetingForm((p) => ({ ...p, notes: e.target.value }))}
                    />
                    <Button type="submit" size="sm" variant="outline">
                      <Video className="h-3.5 w-3.5" />
                      Log Meeting
                    </Button>
                  </form>

                  <form onSubmit={handleAddNote} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Add Note"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Internal note..."
                      />
                      <Input
                        label="Next Follow-Up Date"
                        type="date"
                        value={followUp || lead.nextFollowUpAt || ''}
                        onChange={(e) => setFollowUp(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">
                      <Plus className="h-3.5 w-3.5" />
                      Save Note & Follow-Up
                    </Button>
                  </form>
                </div>
              )}

              {actionTab === 'message' && (
                <form onSubmit={handleSendMessage} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label="Channel"
                      value={msgForm.channel}
                      onChange={(e) => setMsgForm((p) => ({ ...p, channel: e.target.value }))}
                      options={['Email', 'WhatsApp']}
                    />
                    <Select
                      label="Template"
                      value={msgForm.templateId}
                      onChange={(e) => setMsgForm((p) => ({ ...p, templateId: e.target.value }))}
                      options={[
                        { value: 'lead_intro', label: 'Lead Introduction' },
                        { value: 'lead_demo_invite', label: 'Demo Invitation' },
                        { value: 'lead_follow_up', label: 'Lead Follow-Up' },
                      ]}
                    />
                  </div>
                  <Input
                    label="Custom Override Message (Optional)"
                    value={msgForm.customBody}
                    onChange={(e) => setMsgForm((p) => ({ ...p, customBody: e.target.value }))}
                    placeholder="Leave blank to render selected template..."
                  />
                  <Button type="submit" size="sm">
                    <Mail className="h-3.5 w-3.5" />
                    Send {msgForm.channel}
                  </Button>
                </form>
              )}

              {actionTab === 'demo' && (
                <form onSubmit={handleScheduleDemo} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Date & Time (IST)"
                      type="datetime-local"
                      required
                      value={demoForm.demoAt}
                      onChange={(e) => setDemoForm((p) => ({ ...p, demoAt: e.target.value }))}
                    />
                    <Input
                      label="Duration (mins)"
                      type="number"
                      value={demoForm.durationMinutes}
                      onChange={(e) => setDemoForm((p) => ({ ...p, durationMinutes: e.target.value }))}
                    />
                    <Input
                      label="Meeting Link"
                      value={demoForm.meetingLink}
                      onChange={(e) => setDemoForm((p) => ({ ...p, meetingLink: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="sm">
                      <Calendar className="h-3.5 w-3.5" />
                      Schedule Demo & Send Invite
                    </Button>
                    {lead.scheduledDemo?.demoAt && (
                      <Button type="button" size="sm" variant="outline" onClick={handleDownloadIcs}>
                        <Download className="h-3.5 w-3.5" />
                        Download .ics
                      </Button>
                    )}
                  </div>
                </form>
              )}

              {actionTab === 'offer' && (
                <form onSubmit={handleCreateOffer} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Select
                      label="Plan"
                      value={offerForm.plan}
                      onChange={(e) => setOfferForm((p) => ({ ...p, plan: e.target.value }))}
                      options={['Solo', 'Professional', 'Enterprise']}
                    />
                    <Input
                      label="Discount (%)"
                      type="number"
                      min="0"
                      max="100"
                      value={offerForm.discountPct}
                      onChange={(e) => setOfferForm((p) => ({ ...p, discountPct: e.target.value }))}
                    />
                    <Input
                      label="Justification / Notes"
                      value={offerForm.notes}
                      onChange={(e) => setOfferForm((p) => ({ ...p, notes: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" size="sm">
                    <Tag className="h-3.5 w-3.5" />
                    Save Offer
                  </Button>
                </form>
              )}
            </div>
          </Card>

          <Card title="Timeline">
            <div className="space-y-2.5 text-xs">
              {(lead.timeline || []).map((ev) => (
                <div key={ev.id} className="flex items-start justify-between rounded border border-border bg-bg p-2.5">
                  <div>
                    <div className="font-medium text-text">{ev.text}</div>
                    <div className="text-[11px] text-muted">by {ev.by}</div>
                  </div>
                  <span className="font-mono text-[11px] text-muted">{ev.at.slice(0, 16).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card title="Pipeline Controls">
            <div className="space-y-3 text-xs">
              <AdminCan module="Leads" action="Edit">
                <Select
                  label="Stage"
                  value={lead.stage}
                  onChange={(e) => handleStageChange(e.target.value)}
                  options={leadService.LEAD_STAGES}
                />
              </AdminCan>
              <AdminCan module="Leads" action="Assign">
                <Select
                  label="Owner"
                  value={lead.ownerId || ''}
                  onChange={(e) => handleReassign(e.target.value)}
                  options={[
                    { value: '', label: 'Sales Manager Queue' },
                    ...salesExecs.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              </AdminCan>
              <div className="space-y-1 border-t border-border pt-2 text-muted">
                <div>Source: <strong className="text-text">{lead.source}</strong></div>
                <div>Plan Interest: <strong className="text-text">{lead.planOfInterest}</strong></div>
                <div>Approx Clients: <strong className="text-text">{lead.approxClients}</strong></div>
                {lead.nextFollowUpAt && (
                  <div className="flex items-center gap-1 text-primary">
                    <Calendar className="h-3.5 w-3.5" />
                    Follow-up: {lead.nextFollowUpAt}
                  </div>
                )}
                {lead.offer && (
                  <div className="mt-2 rounded border border-border bg-bg p-2">
                    <div className="font-semibold text-text">
                      Offer: {lead.offer.plan} @ <Amount value={lead.offer.offerPrice} /> ({lead.offer.discountPct}% off)
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        lead.offer.status === 'Approved'
                          ? 'bg-success/12 text-success'
                          : lead.offer.status === 'Rejected'
                            ? 'bg-danger/12 text-danger'
                            : 'bg-warning/15 text-warning'
                      }`}
                    >
                      {lead.offer.status}
                    </span>
                  </div>
                )}
                {lead.lostReason && <div className="text-danger">Lost Reason: {lead.lostReason}</div>}
                {lead.wonTenantId && (
                  <div className="pt-1">
                    Converted Tenant:{' '}
                    <Link to={`/admin/filers/${lead.wonTenantId}`} className="font-mono text-primary underline">
                      {lead.wonTenantId}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal isOpen={convertOpen} onClose={() => setConvertOpen(false)} title="Convert Lead to Filer Account" size="lg">
        {convertResult ? (
          <div className="space-y-3 text-xs">
            <CheckCircle2 className="h-8 w-8 text-success" />
            <div className="text-sm font-semibold text-text">
              Converted {convertResult.tenant.firmName} ({convertResult.tenant.id})
            </div>
            <div className="rounded border border-border bg-bg p-3 space-y-1">
              <div>Owner Invited: <strong>{convertResult.owner.email}</strong></div>
              <div>Mock Invite Link: <code className="font-mono text-primary">{convertResult.inviteLink}</code></div>
              <div>GST Invoice: <strong className="font-mono">{convertResult.invoice.invoiceNumber}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <Link to={`/admin/filers/${convertResult.tenant.id}`}>
                <Button size="sm">Open Filer Account</Button>
              </Link>
              <Button size="sm" variant="outline" onClick={() => setConvertOpen(false)}>Close</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConvert} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Firm Name" required value={convertForm.firmName} onChange={(e) => setConvertForm((p) => ({ ...p, firmName: e.target.value }))} />
              <Input label="Owner Name" required value={convertForm.ownerName} onChange={(e) => setConvertForm((p) => ({ ...p, ownerName: e.target.value }))} />
              <Input label="Email" type="email" required value={convertForm.email} onChange={(e) => setConvertForm((p) => ({ ...p, email: e.target.value }))} />
              <Input label="Mobile" required value={convertForm.mobile} onChange={(e) => setConvertForm((p) => ({ ...p, mobile: e.target.value }))} />
              <Input label="State" value={convertForm.state} onChange={(e) => setConvertForm((p) => ({ ...p, state: e.target.value }))} />
              <Input label="GSTIN (Optional)" value={convertForm.gstin} onChange={(e) => setConvertForm((p) => ({ ...p, gstin: e.target.value }))} />
              <Select label="Plan" value={convertForm.plan} onChange={(e) => setConvertForm((p) => ({ ...p, plan: e.target.value }))} options={['Solo', 'Professional', 'Enterprise']} />
              <Input label="Approved Offer Price (₹)" type="number" value={convertForm.offerPrice} onChange={(e) => setConvertForm((p) => ({ ...p, offerPrice: e.target.value }))} placeholder="Plan default if blank" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConvertOpen(false)}>Cancel</Button>
              <Button type="submit">Create Tenant, Owner & Invoice</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
