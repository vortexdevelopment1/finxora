import * as clock from '../../utils/clock';
import { ROLES } from '../../constants/permissions';
import { getPlatformSettings } from '../admin/platformSettingsService';
import {
  getAdminRoles,
  getApprovalSettings,
  hasAdminPermission,
  requestApproval,
} from '../admin/staffRoleService';
import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';
import * as messagingService from '../messagingService';
import * as notificationService from '../notificationService';
import { createConversionInvoice } from '../payments/mockGateway';
import { getPlanLimits } from '../plans';

export const LEAD_SOURCES = [
  'Website contact',
  'Demo request',
  'Free trial',
  'WhatsApp',
  'Email',
  'Campaign',
  'Manual',
  'Import',
  'Referral',
];

export const LEAD_STAGES = [
  'New',
  'Contacted',
  'Demo Scheduled',
  'Proposal Sent',
  'Negotiation',
  'Trial',
  'Won',
  'Lost',
];

export const CALL_OUTCOMES = [
  'Connected',
  'No answer',
  'Busy',
  'Call back later',
  'Wrong number',
];

export const LEAD_REGIONS = ['North', 'West', 'South', 'East', 'Central'];

export const DEFAULT_LEAD_ASSIGNMENT_RULES = [
  {
    id: 'lrule_enterprise',
    name: 'Enterprise Interest to Sales Manager',
    source: '',
    region: '',
    planOfInterest: 'Enterprise',
    team: 'Sales',
    specificExecutiveId: '',
    method: 'least_open',
    enabled: true,
  },
  {
    id: 'lrule_default',
    name: 'Default Sales Round-Robin',
    source: '',
    region: '',
    planOfInterest: '',
    team: 'Sales',
    specificExecutiveId: '',
    method: 'round_robin',
    enabled: true,
  },
];

const STATE_REGION_MAP = {
  delhi: 'North',
  haryana: 'North',
  punjab: 'North',
  'uttar pradesh': 'North',
  rajasthan: 'North',
  chandigarh: 'North',
  uttarakhand: 'North',
  'himachal pradesh': 'North',
  'jammu and kashmir': 'North',
  maharashtra: 'West',
  gujarat: 'West',
  goa: 'West',
  karnataka: 'South',
  'tamil nadu': 'South',
  telangana: 'South',
  kerala: 'South',
  'andhra pradesh': 'South',
  'west bengal': 'East',
  odisha: 'East',
  bihar: 'East',
  jharkhand: 'East',
  assam: 'East',
  'madhya pradesh': 'Central',
  chhattisgarh: 'Central',
};

export function deriveRegionFromState(state = '') {
  const key = String(state || '').trim().toLowerCase();
  return STATE_REGION_MAP[key] || 'West';
}

export function normalizeMobile(mobile = '') {
  const digits = String(mobile || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function normalizeEmail(email = '') {
  return String(email || '').trim().toLowerCase();
}

export function normalizeFirmName(firmName = '') {
  return String(firmName || '')
    .toLowerCase()
    .replace(/&\s*associates/gi, '')
    .replace(/&\s*co\b/gi, '')
    .replace(/\bllp\b/gi, '')
    .replace(/\bpvt\.?\s*ltd\.?\b/gi, '')
    .replace(/[^a-z0-9]/g, '');
}

export function findDuplicateLead({ mobile, email, firmName }) {
  const leads = db.get('crm_leads', []);
  const normMob = normalizeMobile(mobile);
  const normEmail = normalizeEmail(email);
  const normFirm = normalizeFirmName(firmName);

  return (
    leads.find((l) => {
      if (normMob && normMob.length === 10 && normalizeMobile(l.mobile) === normMob) return true;
      if (normEmail && normalizeEmail(l.email) === normEmail) return true;
      if (normFirm && normFirm.length >= 3 && normalizeFirmName(l.firmName) === normFirm) return true;
      return false;
    }) || null
  );
}

export function getLeadAssignmentRules() {
  const saved = db.get('crm_assignment_rules', null);
  return Array.isArray(saved) && saved.length > 0 ? saved : [...DEFAULT_LEAD_ASSIGNMENT_RULES];
}

export function saveLeadAssignmentRules(rules) {
  const session = getSession();
  const roleIds = session?.adminRoles || [];
  const allowed =
    roleIds.includes('role_super_admin') ||
    roleIds.includes('role_sales_manager') ||
    session?.role === 'Super Admin';
  if (!allowed || !hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Only Super Admin or Sales Manager can edit lead assignment rules.');
  }
  db.set('crm_assignment_rules', rules);
  auditService.log('lead_rules_updated', `Saved ${rules.length} lead assignment rules`, null, {
    entity: 'CRM Assignment Rules',
  });
  return rules;
}

function getActiveSalesExecs(team = 'Sales') {
  return db
    .get('users', [])
    .filter(
      (u) =>
        u.portal === 'admin' &&
        u.status !== 'Deactivated' &&
        (u.adminRoles || []).includes('role_sales_exec') &&
        (!team || (u.team || 'Sales') === team)
    );
}

export function assignLeadByRules(leadData, existingLeads = null) {
  const rules = getLeadAssignmentRules().filter((r) => r.enabled !== false);
  const matched = rules.find((r) => {
    if (r.source && r.source !== leadData.source) return false;
    if (r.region && r.region !== leadData.region) return false;
    if (r.planOfInterest && r.planOfInterest !== leadData.planOfInterest) return false;
    return true;
  });

  if (!matched) {
    return { ownerId: null, ownerName: 'Sales Manager Queue' };
  }

  if (matched.specificExecutiveId) {
    const exec = db
      .get('users', [])
      .find((u) => u.id === matched.specificExecutiveId && u.status !== 'Deactivated');
    if (exec) return { ownerId: exec.id, ownerName: exec.name };
  }

  const execs = getActiveSalesExecs(matched.team);
  if (execs.length === 0) {
    return { ownerId: null, ownerName: 'Sales Manager Queue' };
  }

  let picked = null;
  if (matched.method === 'least_open') {
    const all = existingLeads || db.get('crm_leads', []);
    const counts = Object.fromEntries(
      execs.map((e) => [
        e.id,
        all.filter((l) => l.ownerId === e.id && !['Won', 'Lost'].includes(l.stage)).length,
      ])
    );
    picked = [...execs].sort((a, b) => counts[a.id] - counts[b.id])[0];
  } else {
    const cursors = db.get('crm_rr_cursors', {});
    const idx = Number(cursors[matched.id] || 0) % execs.length;
    picked = execs[idx];
    db.set('crm_rr_cursors', { ...cursors, [matched.id]: idx + 1 });
  }

  return { ownerId: picked.id, ownerName: picked.name };
}

function isSalesExecOnly(session) {
  if (!session || session.portal !== 'admin') return false;
  const roleIds = session.adminRoles || [];
  if (
    roleIds.includes('role_super_admin') ||
    roleIds.includes('role_sales_manager') ||
    roleIds.includes('role_marketing') ||
    session.role === 'Super Admin'
  ) {
    return false;
  }
  const roles = getAdminRoles().filter((r) => r.active && roleIds.includes(r.id));
  return roles.every((r) => r.scope === 'Assigned to me');
}

export function isMarketingOnly(session) {
  if (!session || session.portal !== 'admin') return false;
  const roleIds = session.adminRoles || [];
  return (
    roleIds.includes('role_marketing') &&
    !roleIds.includes('role_super_admin') &&
    !roleIds.includes('role_sales_manager') &&
    !roleIds.includes('role_sales_exec') &&
    session.role !== 'Super Admin'
  );
}

export function getLeads({ stage = '', source = '', region = '', ownerId = '', search = '', overdue = false } = {}) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'View')) {
    throw new Error('Access denied: missing Leads (View) permission.');
  }
  if (isMarketingOnly(session)) {
    throw new Error('Access denied: Marketing role can only view Lead-Source & Campaign reports.');
  }

  const restricted = isSalesExecOnly(session);
  const q = search.trim().toLowerCase();
  const todayStr = clock.nowIso().slice(0, 10);
  const leads = db.get('crm_leads', []);

  return leads.filter((l) => {
    if (restricted && l.ownerId !== session.userId) return false;
    if (stage && l.stage !== stage) return false;
    if (source && l.source !== source) return false;
    if (region && l.region !== region) return false;
    if (ownerId && l.ownerId !== ownerId) return false;
    if (overdue) {
      if (!l.nextFollowUpAt || l.nextFollowUpAt >= todayStr || ['Won', 'Lost'].includes(l.stage)) {
        return false;
      }
    }
    if (q) {
      const hay = `${l.id} ${l.name} ${l.firmName} ${l.email} ${l.mobile} ${l.city}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getLeadById(id) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'View')) {
    throw new Error('Access denied: missing Leads (View) permission.');
  }
  if (isMarketingOnly(session)) {
    throw new Error('Access denied: Marketing role can only view Lead-Source & Campaign reports.');
  }
  const lead = db.get('crm_leads', []).find((l) => l.id === id);
  if (!lead) return null;
  if (isSalesExecOnly(session) && lead.ownerId !== session.userId) {
    throw new Error('Access denied: Sales Executives can only view leads assigned to them.');
  }
  return lead;
}

export function createLead(
  payload,
  { duplicateAction = 'check', overrideReason = '', isPublic = false } = {}
) {
  const session = getSession();
  if (!isPublic && session?.portal === 'admin' && !hasAdminPermission(session, 'Leads', 'Create')) {
    throw new Error('Access denied: missing Leads (Create) permission.');
  }

  if (!payload.name?.trim() || !payload.firmName?.trim()) {
    throw new Error('Contact name and firm name are required.');
  }

  const duplicate = findDuplicateLead(payload);
  if (duplicate && duplicateAction === 'check') {
    return { duplicateDetected: true, existingLead: duplicate };
  }

  const nowIso = clock.nowIso();
  const leads = db.get('crm_leads', []);

  if (duplicate && duplicateAction === 'merge') {
    const merged = {
      ...duplicate,
      city: duplicate.city || payload.city || '',
      state: duplicate.state || payload.state || '',
      region: duplicate.region || deriveRegionFromState(payload.state),
      approxClients: duplicate.approxClients || Number(payload.approxClients) || 0,
      approxReturnsPerYear:
        duplicate.approxReturnsPerYear || Number(payload.approxReturnsPerYear) || 0,
      planOfInterest: payload.planOfInterest || duplicate.planOfInterest,
      stage: payload.stage || duplicate.stage,
      wonTenantId: payload.wonTenantId || duplicate.wonTenantId || null,
      updatedAt: nowIso,
      timeline: [
        {
          id: db.generateId('ltl'),
          type: 'merged',
          text: `Merged new inquiry (${payload.source || 'Manual'}) into existing lead.`,
          by: session?.name || 'Public Form',
          at: nowIso,
        },
        ...(duplicate.timeline || []),
      ],
    };
    const next = leads.map((l) => (l.id === duplicate.id ? merged : l));
    db.set('crm_leads', next);
    auditService.log('lead_merged', `Merged inquiry into lead ${duplicate.id}`, null, {
      entity: `Lead (${duplicate.id})`,
    });
    return { duplicateDetected: false, merged: true, lead: merged };
  }

  if (duplicate && duplicateAction === 'create_anyway' && !overrideReason?.trim()) {
    throw new Error('A reason is required to create a duplicate lead anyway.');
  }

  const region = payload.region || deriveRegionFromState(payload.state);
  const assignment = assignLeadByRules(
    {
      source: payload.source || 'Manual',
      region,
      planOfInterest: payload.planOfInterest || 'Professional',
    },
    leads
  );

  const lead = {
    id: `LD-${1001 + leads.length}`,
    name: payload.name.trim(),
    firmName: payload.firmName.trim(),
    mobile: String(payload.mobile || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    city: String(payload.city || '').trim(),
    state: String(payload.state || '').trim(),
    region,
    approxClients: Number(payload.approxClients) || 0,
    approxReturnsPerYear: Number(payload.approxReturnsPerYear) || 0,
    source: payload.source || 'Manual',
    campaign: String(payload.campaign || '').trim(),
    utm: payload.utm || { utm_source: '', utm_campaign: '', utm_medium: '' },
    planOfInterest: payload.planOfInterest || 'Professional',
    stage: payload.stage || 'New',
    ownerId: assignment.ownerId,
    ownerName: assignment.ownerName,
    notes: String(payload.notes || '').trim(),
    nextFollowUpAt: payload.nextFollowUpAt || null,
    lostReason: '',
    wonTenantId: payload.wonTenantId || null,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'created',
        text: overrideReason
          ? `Lead created (${payload.source || 'Manual'}) — duplicate override: ${overrideReason}`
          : `Lead captured via ${payload.source || 'Manual'}.`,
        by: session?.name || 'Public Form',
        at: nowIso,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.set('crm_leads', [lead, ...leads]);
  auditService.log('lead_created', `Created lead ${lead.id} (${lead.firmName})`, null, {
    entity: `Lead (${lead.id})`,
  });

  if (lead.ownerId) {
    notificationService.add({
      type: 'info',
      dedupeKey: `lead_assigned_${lead.id}_${lead.ownerId}`,
      title: `New Lead Assigned: ${lead.firmName}`,
      message: `${lead.name} (${lead.source})`,
      link: `/admin/leads/${lead.id}`,
      userId: lead.ownerId,
      tenantId: null,
    });
  }

  return { duplicateDetected: false, lead };
}

export function captureSignupLead({ name, firmName, mobile, email, tenantId }) {
  const existing = findDuplicateLead({ mobile, email, firmName });
  if (existing) {
    return createLead(
      {
        name,
        firmName,
        mobile,
        email,
        source: 'Free trial',
        stage: 'Trial',
        wonTenantId: tenantId,
      },
      { duplicateAction: 'merge', isPublic: true }
    );
  }
  return createLead(
    {
      name,
      firmName,
      mobile,
      email,
      source: 'Free trial',
      planOfInterest: 'Trial',
      stage: 'Trial',
      wonTenantId: tenantId,
    },
    { duplicateAction: 'create_anyway', overrideReason: 'Self-signup', isPublic: true }
  );
}

export function simulateInboundLead(channel = 'WhatsApp') {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Create')) {
    throw new Error('Access denied: missing Leads (Create) permission.');
  }
  const n = Math.floor(100 + Math.random() * 900);
  return createLead(
    {
      name: `CA Inbound ${n}`,
      firmName: `Desai & Partners ${n}`,
      mobile: `98201${String(n).padStart(5, '0')}`,
      email: `inbound${n}@desaica.in`,
      city: 'Pune',
      state: 'Maharashtra',
      approxClients: 180,
      approxReturnsPerYear: 450,
      source: channel,
      planOfInterest: 'Professional',
    },
    { duplicateAction: 'create_anyway', overrideReason: 'Demo simulation' }
  );
}

export function updateLeadStage(leadId, nextStage, { lostReason = '', wonTenantId = '' } = {}) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  if (nextStage === 'Lost' && !lostReason?.trim()) {
    throw new Error('A lost reason is required when marking a lead as Lost.');
  }

  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const nowIso = clock.nowIso();
  const updated = {
    ...prev,
    stage: nextStage,
    lostReason: nextStage === 'Lost' ? lostReason.trim() : prev.lostReason,
    wonTenantId: nextStage === 'Won' && wonTenantId ? wonTenantId : prev.wonTenantId,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'stage',
        text: `Stage moved: ${prev.stage} → ${nextStage}${lostReason ? ` (${lostReason})` : ''}`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };

  leads[idx] = updated;
  db.set('crm_leads', leads);
  auditService.log('lead_stage_changed', `${leadId}: ${prev.stage} → ${nextStage}`, null, {
    entity: `Lead (${leadId})`,
    beforeAfter: `stage: ${prev.stage} → ${nextStage}`,
  });
  return updated;
}

export function reassignLead(leadId, ownerId) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Assign')) {
    throw new Error('Access denied: missing Leads (Assign) permission.');
  }
  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const exec = ownerId ? db.get('users', []).find((u) => u.id === ownerId) : null;
  const ownerName = exec ? exec.name : 'Sales Manager Queue';
  const nowIso = clock.nowIso();

  const updated = {
    ...prev,
    ownerId: exec ? exec.id : null,
    ownerName,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'assigned',
        text: `Reassigned from ${prev.ownerName} to ${ownerName}`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };

  leads[idx] = updated;
  db.set('crm_leads', leads);
  auditService.log('lead_reassigned', `Reassigned ${leadId} to ${ownerName}`, null, {
    entity: `Lead (${leadId})`,
    beforeAfter: `owner: ${prev.ownerName} → ${ownerName}`,
  });

  if (updated.ownerId) {
    notificationService.add({
      type: 'info',
      dedupeKey: `lead_reassigned_${leadId}_${updated.ownerId}_${nowIso}`,
      title: `Lead Assigned: ${updated.firmName}`,
      message: `Assigned to you by ${session.name}`,
      link: `/admin/leads/${leadId}`,
      userId: updated.ownerId,
      tenantId: null,
    });
  }
  return updated;
}

export function addLeadActivity(leadId, { note, nextFollowUpAt = null }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const nowIso = clock.nowIso();
  const updated = {
    ...prev,
    notes: note?.trim() ? note.trim() : prev.notes,
    nextFollowUpAt: nextFollowUpAt !== null ? nextFollowUpAt : prev.nextFollowUpAt,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'note',
        text: note?.trim() || `Follow-up scheduled for ${nextFollowUpAt}`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };
  leads[idx] = updated;
  db.set('crm_leads', leads);
  return updated;
}

// --- Section E: Lead Detail Actions ---

export function logLeadCall(leadId, { outcome = 'Connected', duration = '5 mins', notes = '' }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const nowIso = clock.nowIso();
  const updated = {
    ...prev,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'call',
        text: `Call logged (${outcome}, ${duration})${notes ? `: ${notes}` : ''}`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };
  leads[idx] = updated;
  db.set('crm_leads', leads);
  auditService.log('lead_call_logged', `Logged call on ${leadId} (${outcome})`, null, {
    entity: `Lead (${leadId})`,
  });
  return updated;
}

export function logLeadMeeting(leadId, { summary = 'Product walkthrough', duration = '30 mins', notes = '' }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const nowIso = clock.nowIso();
  const updated = {
    ...prev,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'meeting',
        text: `Meeting: ${summary} (${duration})${notes ? ` — ${notes}` : ''}`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };
  leads[idx] = updated;
  db.set('crm_leads', leads);
  auditService.log('lead_meeting_logged', `Logged meeting on ${leadId}`, null, {
    entity: `Lead (${leadId})`,
  });
  return updated;
}

export function sendLeadMessage(leadId, { channel = 'Email', templateId = 'lead_intro', customBody = null }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const lead = leads[idx];
  const recipient = channel === 'WhatsApp' ? lead.mobile : lead.email;
  const msg = messagingService.sendMessage({
    channel,
    recipient,
    templateId,
    variables: {
      leadName: lead.name,
      firmName: lead.firmName,
      agentName: session.name,
      demoTime: lead.scheduledDemo?.demoAt ? lead.scheduledDemo.demoAt.replace('T', ' ').slice(0, 16) : 'TBD',
    },
    skipPreferenceCheck: true,
    customBody,
  });

  const nowIso = clock.nowIso();
  const updated = {
    ...lead,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'message',
        text: `Sent ${channel} (${templateId}) to ${recipient}`,
        by: session.name,
        at: nowIso,
      },
      ...(lead.timeline || []),
    ],
  };
  leads[idx] = updated;
  db.set('crm_leads', leads);
  auditService.log('lead_message_sent', `Sent ${channel} to ${leadId}`, null, {
    entity: `Lead (${leadId})`,
  });
  return { lead: updated, message: msg };
}

function toIstIcsStamp(isoOrDate) {
  const d = new Date(isoOrDate);
  // Format in Asia/Kolkata (+05:30) as YYYYMMDDTHHMMSS
  const istMs = d.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}${pad(ist.getUTCMinutes())}${pad(ist.getUTCSeconds())}`;
}

export function generateDemoIcs(lead) {
  const demo = lead.scheduledDemo;
  if (!demo?.demoAt) throw new Error('No demo scheduled for this lead.');
  const start = new Date(demo.demoAt);
  const end = new Date(start.getTime() + (Number(demo.durationMinutes) || 30) * 60 * 1000);
  const dtStart = toIstIcsStamp(start);
  const dtEnd = toIstIcsStamp(end);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Finxora//CRM Demo Scheduler//EN',
    'BEGIN:VEVENT',
    `UID:${lead.id}-${dtStart}@finxora.in`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
    `SUMMARY:Finxora Demo – ${lead.firmName}`,
    `DESCRIPTION:Product walkthrough with ${lead.name}. Link: ${demo.meetingLink || 'https://meet.finxora.in/demo'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function scheduleLeadDemo(leadId, { demoAt, durationMinutes = 30, meetingLink = 'https://meet.finxora.in/demo' }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }
  if (!demoAt) throw new Error('Demo date/time is required.');

  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const prev = leads[idx];
  const nowIso = clock.nowIso();
  const updated = {
    ...prev,
    stage: 'Demo Scheduled',
    scheduledDemo: {
      demoAt,
      durationMinutes: Number(durationMinutes) || 30,
      meetingLink: meetingLink.trim(),
      scheduledBy: session.name,
    },
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'demo',
        text: `Demo scheduled for ${demoAt.replace('T', ' ').slice(0, 16)} (${durationMinutes}m). Invite email sent.`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };

  leads[idx] = updated;
  db.set('crm_leads', leads);

  messagingService.sendMessage({
    channel: 'Email',
    recipient: updated.email,
    templateId: 'lead_demo_invite',
    variables: {
      leadName: updated.name,
      firmName: updated.firmName,
      agentName: session.name,
      demoTime: demoAt.replace('T', ' ').slice(0, 16),
    },
    skipPreferenceCheck: true,
  });

  auditService.log('lead_demo_scheduled', `Scheduled demo for ${leadId} at ${demoAt}`, null, {
    entity: `Lead (${leadId})`,
    beforeAfter: `stage: ${prev.stage} → Demo Scheduled`,
  });

  return { lead: updated, ics: generateDemoIcs(updated) };
}

export function checkLeadDemoReminders() {
  const leads = db.get('crm_leads', []);
  const nowMs = clock.nowMs();
  const oneHourMs = 60 * 60 * 1000;
  const created = [];

  for (const lead of leads) {
    if (lead.stage !== 'Demo Scheduled' || !lead.scheduledDemo?.demoAt || !lead.ownerId) continue;
    const demoMs = new Date(lead.scheduledDemo.demoAt).getTime();
    const diff = demoMs - nowMs;
    if (diff > 0 && diff <= oneHourMs) {
      const ntf = notificationService.add({
        type: 'info',
        dedupeKey: `lead_demo_rem_${lead.id}_${lead.scheduledDemo.demoAt}`,
        title: `Upcoming Demo in <1h: ${lead.firmName}`,
        message: `Demo with ${lead.name} at ${lead.scheduledDemo.demoAt.replace('T', ' ').slice(0, 16)}.`,
        link: `/admin/leads/${lead.id}`,
        userId: lead.ownerId,
        tenantId: null,
      });
      if (ntf) created.push(ntf);
    }
  }
  return created;
}

export function createLeadOffer(leadId, { plan = 'Professional', discountPct = 0, notes = '' }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }

  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const limits = getPlanLimits(plan);
  const basePrice = Number(limits.priceYearly) || 0;
  const pct = Math.max(0, Math.min(100, Number(discountPct) || 0));
  const offerPrice = Math.round(basePrice * (1 - pct / 100));
  const maxLimit = getPlatformSettings().leadDiscountLimitPct ?? 15;
  const needsApproval = pct > maxLimit && getApprovalSettings().requireApproval;

  const nowIso = clock.nowIso();
  const prev = leads[idx];
  let approvalRequestId = null;

  if (needsApproval) {
    const req = requestApproval({
      action: 'Approve Lead Discount',
      targetSummary: `${prev.firmName} (${plan}: ${pct}% off → ₹${offerPrice})`,
      reason: notes || `Discount ${pct}% exceeds ${maxLimit}% limit.`,
      payload: { leadId, plan, discountPct: pct, offerPrice },
    });
    approvalRequestId = req.id;
  }

  const offer = {
    plan,
    basePrice,
    discountPct: pct,
    offerPrice,
    status: needsApproval ? 'Pending approval' : 'Approved',
    approvalRequestId,
    createdBy: session.name,
    createdAt: nowIso,
  };

  leads[idx] = {
    ...prev,
    planOfInterest: plan,
    offer,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'offer',
        text: `Offer created: ${plan} at ₹${offerPrice} (${pct}% off) — ${offer.status}.`,
        by: session.name,
        at: nowIso,
      },
      ...(prev.timeline || []),
    ],
  };

  db.set('crm_leads', leads);
  auditService.log('lead_offer_created', `Created ${pct}% offer on ${leadId} (${offer.status})`, null, {
    entity: `Lead (${leadId})`,
  });
  return leads[idx];
}

// --- Section F: Convert to Customer ---

export function convertLeadToCustomer(
  leadId,
  { firmName, ownerName, email, mobile, state = 'Maharashtra', gstin = '', plan = 'Professional', offerPrice }
) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Access denied: missing Leads (Edit) permission.');
  }

  const leads = db.get('crm_leads', []);
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) throw new Error('Lead not found.');

  const lead = leads[idx];
  if (lead.wonTenantId) {
    throw new Error('This lead has already been converted to a Filer account.');
  }
  if (!['Won', 'Negotiation'].includes(lead.stage)) {
    throw new Error('Only Won or Negotiation leads can be converted.');
  }
  if (lead.offer && lead.offer.status !== 'Approved') {
    throw new Error('Offer discount is pending approval or rejected and cannot be used for conversion.');
  }

  const limits = getPlanLimits(plan);
  const finalPrice =
    offerPrice !== undefined && offerPrice !== null && offerPrice !== ''
      ? Number(offerPrice)
      : lead.offer?.offerPrice ?? limits.priceYearly;

  const nowIso = clock.nowIso();
  const expiryIso = new Date(clock.nowMs() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const tenantId = db.generateId('ten');

  const newTenant = {
    id: tenantId,
    firmName: (firmName || lead.firmName).trim(),
    pan: `CONV${String(Math.floor(1000 + Math.random() * 9000))}A`,
    state,
    address: lead.city || '',
    gstin: String(gstin || '').toUpperCase(),
    plan: limits.name,
    memberLimit: limits.memberLimit,
    clientLimit: limits.clientLimit === Infinity ? null : limits.clientLimit,
    storageLimitBytes: limits.storageLimitBytes,
    subscriptionStartAt: nowIso,
    subscriptionExpiresAt: expiryIso,
    trialEndsAt: null,
    autoRenew: false,
    convertedFromLeadId: lead.id,
    overrides: {},
    settings: { reviewerCanViewCredentials: false, staffCanFileReturns: false },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const inviteToken = db.generateId('invtok');
  const ownerUser = {
    id: db.generateId('usr'),
    tenantId,
    portal: 'filer',
    name: (ownerName || lead.name).trim(),
    email: (email || lead.email).trim().toLowerCase(),
    mobile: (mobile || lead.mobile).trim(),
    password: '',
    role: ROLES.OWNER,
    status: 'Invited',
    inviteToken,
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 1,
    lastLoginAt: null,
  };

  db.set('tenants', [...db.get('tenants', []), newTenant]);
  db.set('users', [...db.get('users', []), ownerUser]);

  const { invoice } = createConversionInvoice({
    tenant: newTenant,
    buyerDetails: { firmName: newTenant.firmName, state, gstin },
    planName: limits.name,
    offerPrice: finalPrice,
    invoiceDate: clock.now(),
  });

  leads[idx] = {
    ...lead,
    stage: 'Won',
    wonTenantId: tenantId,
    updatedAt: nowIso,
    timeline: [
      {
        id: db.generateId('ltl'),
        type: 'converted',
        text: `Converted to Filer account ${newTenant.firmName} (${tenantId}) with invoice ${invoice.invoiceNumber}.`,
        by: session.name,
        at: nowIso,
      },
      ...(lead.timeline || []),
    ],
  };
  db.set('crm_leads', leads);

  auditService.log('lead_converted', `Converted lead ${leadId} to tenant ${tenantId}`, null, {
    entity: `Lead (${leadId})`,
    beforeAfter: `stage: ${lead.stage} → Won (${tenantId})`,
  });

  return {
    lead: leads[idx],
    tenant: newTenant,
    owner: ownerUser,
    inviteLink: `/filer/login?invite=${inviteToken}`,
    invoice,
  };
}

export function validateLeadImportRows(rows = []) {
  return rows.map((row, idx) => {
    const errors = [];
    if (!row.name?.trim()) errors.push('Missing contact name');
    if (!row.firmName?.trim()) errors.push('Missing firm name');
    if (!row.email?.trim() && !row.mobile?.trim()) errors.push('Email or mobile required');
    const dup = errors.length === 0 ? findDuplicateLead(row) : null;
    return {
      rowNumber: idx + 1,
      data: row,
      errors,
      duplicate: dup,
      valid: errors.length === 0,
    };
  });
}

export function importValidLeadRows(validatedRows = [], { duplicateAction = 'merge' } = {}) {
  let imported = 0;
  let merged = 0;
  for (const r of validatedRows) {
    if (!r.valid) continue;
    const res = createLead(
      { ...r.data, source: r.data.source || 'Import' },
      { duplicateAction, overrideReason: 'Bulk import' }
    );
    if (res.merged) merged += 1;
    else if (res.lead) imported += 1;
  }
  return { imported, merged };
}

// --- Section G1: Sales Targets ---

export const DEFAULT_EXEC_TARGET = {
  leadsContacted: 20,
  demosDone: 8,
  dealsWon: 3,
  revenueWon: 45000,
  dailyFollowUpTarget: 5,
};

export function getMonthlyTargets(month = clock.nowIso().slice(0, 7)) {
  const all = db.get('crm_targets', {});
  return all[month] || {};
}

export function saveMonthlyTargets(month, targetsByExec) {
  const session = getSession();
  const roleIds = session?.adminRoles || [];
  const allowed =
    roleIds.includes('role_super_admin') ||
    roleIds.includes('role_sales_manager') ||
    session?.role === 'Super Admin';
  if (!allowed || !hasAdminPermission(session, 'Leads', 'Edit')) {
    throw new Error('Only Sales Manager or Super Admin can update sales targets.');
  }
  const all = db.get('crm_targets', {});
  const next = { ...all, [month]: targetsByExec };
  db.set('crm_targets', next);
  auditService.log('lead_targets_updated', `Updated monthly sales targets for ${month}`, null, {
    entity: `Sales Targets (${month})`,
  });
  return targetsByExec;
}

export function copyLastMonthTargets(targetMonth = clock.nowIso().slice(0, 7)) {
  const [y, m] = targetMonth.split('-').map(Number);
  const prevDate = new Date(Date.UTC(y, m - 2, 1));
  const prevMonth = prevDate.toISOString().slice(0, 7);
  const prevTargets = getMonthlyTargets(prevMonth);
  if (Object.keys(prevTargets).length === 0) {
    throw new Error(`No targets found for previous month (${prevMonth}).`);
  }
  const copied = structuredClone(prevTargets);
  return saveMonthlyTargets(targetMonth, copied);
}

// --- Section G2 & G3: CRM Reports & Dashboard KPIs ---

export const FUNNEL_STAGES = [
  'New',
  'Contacted',
  'Demo Scheduled',
  'Trial',
  'Negotiation',
  'Won',
];

function getLeadRevenue(lead) {
  if (lead.offer?.offerPrice !== undefined && lead.offer?.offerPrice !== null) {
    return Number(lead.offer.offerPrice) || 0;
  }
  const limits = getPlanLimits(lead.planOfInterest || 'Professional');
  return Number(limits.priceYearly) || 0;
}

export function computeFunnelMetrics(leads = []) {
  const counts = Object.fromEntries(FUNNEL_STAGES.map((s) => [s, 0]));
  leads.forEach((l) => {
    if (l.stage in counts) counts[l.stage] += 1;
  });

  const rows = FUNNEL_STAGES.map((stage, idx) => {
    const count = counts[stage];
    const prevCount = idx === 0 ? leads.length : counts[FUNNEL_STAGES[idx - 1]];
    const conversionPct =
      idx === 0
        ? 100
        : prevCount > 0
          ? Math.round((count / prevCount) * 100)
          : 0;
    return { stage, count, conversionPct };
  });

  const wonCount = counts.Won || 0;
  const overallConversionPct = leads.length > 0 ? Math.round((wonCount / leads.length) * 100) : 0;
  return { rows, overallConversionPct, total: leads.length, wonCount };
}

function buildSourceAndCampaignStats(leads = []) {
  const sourceMap = {};
  const utmMap = {};

  leads.forEach((l) => {
    const src = l.source || 'Other';
    if (!sourceMap[src]) sourceMap[src] = { source: src, leads: 0, won: 0, revenue: 0 };
    sourceMap[src].leads += 1;
    if (l.stage === 'Won') {
      sourceMap[src].won += 1;
      sourceMap[src].revenue += getLeadRevenue(l);
    }

    const camp = l.campaign || l.utm?.utm_campaign || 'Direct / None';
    const utmSrc = l.utm?.utm_source || src;
    const key = `${camp}__${utmSrc}`;
    if (!utmMap[key]) {
      utmMap[key] = { campaign: camp, utmSource: utmSrc, leads: 0, won: 0, revenue: 0 };
    }
    utmMap[key].leads += 1;
    if (l.stage === 'Won') {
      utmMap[key].won += 1;
      utmMap[key].revenue += getLeadRevenue(l);
    }
  });

  const bySource = Object.values(sourceMap).map((r) => ({
    ...r,
    pct: leads.length ? Math.round((r.leads / leads.length) * 100) : 0,
    conversionPct: r.leads ? Math.round((r.won / r.leads) * 100) : 0,
  }));

  const byCampaignUtm = Object.values(utmMap).map((r) => ({
    ...r,
    conversionPct: r.leads ? Math.round((r.won / r.leads) * 100) : 0,
  }));

  return { bySource, byCampaignUtm };
}

export function getMarketingSourceReport(filters = {}) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'View')) {
    throw new Error('Access denied: missing Leads (View) permission.');
  }
  const leads = filterLeadsForReport(db.get('crm_leads', []), filters, session);
  return buildSourceAndCampaignStats(leads);
}

function filterLeadsForReport(leads, { dateFrom = '', dateTo = '', executiveId = '', source = '', region = '' } = {}, session = null) {
  const restricted = session ? isSalesExecOnly(session) : false;
  return leads.filter((l) => {
    if (restricted && l.ownerId !== session.userId) return false;
    if (executiveId && l.ownerId !== executiveId) return false;
    if (source && l.source !== source) return false;
    if (region && l.region !== region) return false;
    const day = (l.createdAt || '').slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  });
}

export function getCrmReports({
  dateFrom = '',
  dateTo = '',
  executiveId = '',
  source = '',
  region = '',
  month = clock.nowIso().slice(0, 7),
  nowDate = clock.now(),
} = {}) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Leads', 'View')) {
    throw new Error('Access denied: missing Leads (View) permission.');
  }

  const allLeads = filterLeadsForReport(
    db.get('crm_leads', []),
    { dateFrom, dateTo, executiveId, source, region },
    session
  );

  const { bySource, byCampaignUtm } = buildSourceAndCampaignStats(allLeads);

  if (isMarketingOnly(session)) {
    return { marketingOnly: true, bySource, byCampaignUtm, totalLeads: allLeads.length };
  }

  const byStage = LEAD_STAGES.map((stage) => {
    const count = allLeads.filter((l) => l.stage === stage).length;
    return { stage, count, pct: allLeads.length ? Math.round((count / allLeads.length) * 100) : 0 };
  });

  const execs = db
    .get('users', [])
    .filter((u) => u.portal === 'admin' && (u.adminRoles || []).includes('role_sales_exec'));
  const visibleExecs = isSalesExecOnly(session)
    ? execs.filter((e) => e.id === session.userId)
    : execs;

  const byExecutive = visibleExecs.map((e) => {
    const mine = allLeads.filter((l) => l.ownerId === e.id);
    const won = mine.filter((l) => l.stage === 'Won').length;
    return {
      executiveId: e.id,
      name: e.name,
      count: mine.length,
      won,
      pct: allLeads.length ? Math.round((mine.length / allLeads.length) * 100) : 0,
    };
  });

  const funnel = computeFunnelMetrics(allLeads);

  const todayStr = nowDate.toISOString().slice(0, 10);
  const weekAgoStr = new Date(nowDate.getTime() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const dueToday = allLeads.filter((l) => l.nextFollowUpAt === todayStr && !['Won', 'Lost'].includes(l.stage));
  const overdueLeads = allLeads.filter(
    (l) => l.nextFollowUpAt && l.nextFollowUpAt < todayStr && !['Won', 'Lost'].includes(l.stage)
  );
  const overdueByExec = visibleExecs.map((e) => ({
    executiveId: e.id,
    name: e.name,
    overdueCount: overdueLeads.filter((l) => l.ownerId === e.id).length,
  }));
  const completedThisWeek = allLeads.reduce((acc, l) => {
    const hits = (l.timeline || []).filter(
      (ev) => ['call', 'meeting', 'note'].includes(ev.type) && (ev.at || '').slice(0, 10) >= weekAgoStr
    ).length;
    return acc + hits;
  }, 0);

  const revMap = {};
  allLeads
    .filter((l) => l.stage === 'Won')
    .forEach((l) => {
      const m = (l.updatedAt || l.createdAt || todayStr).slice(0, 7);
      revMap[m] = (revMap[m] || 0) + getLeadRevenue(l);
    });
  const revenueByMonth = Object.entries(revMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([m, revenue]) => ({ month: m, revenue }));

  // Targets vs Actuals with pro-rated target
  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const daysPassed =
    month === todayStr.slice(0, 7)
      ? Math.max(1, Math.min(daysInMonth, nowDate.getUTCDate()))
      : month < todayStr.slice(0, 7)
        ? daysInMonth
        : 1;
  const monthTargets = getMonthlyTargets(month);

  const targetsVsActuals = visibleExecs.map((e) => {
    const tgt = { ...DEFAULT_EXEC_TARGET, ...(monthTargets[e.id] || {}) };
    const mineMonth = allLeads.filter(
      (l) => l.ownerId === e.id && (l.updatedAt || l.createdAt || '').slice(0, 7) === month
    );
    const actualContacted = mineMonth.filter((l) => l.stage !== 'New').length;
    const actualDemos = mineMonth.filter((l) =>
      ['Demo Scheduled', 'Proposal Sent', 'Negotiation', 'Trial', 'Won'].includes(l.stage)
    ).length;
    const wonLeads = mineMonth.filter((l) => l.stage === 'Won');
    const actualWon = wonLeads.length;
    const actualRevenue = wonLeads.reduce((s, l) => s + getLeadRevenue(l), 0);

    const proRate = (val) => Math.max(1, Math.round((val * daysPassed) / daysInMonth));
    const proRated = {
      leadsContacted: proRate(tgt.leadsContacted),
      demosDone: proRate(tgt.demosDone),
      dealsWon: proRate(tgt.dealsWon),
      revenueWon: proRate(tgt.revenueWon),
    };

    return {
      executiveId: e.id,
      name: e.name,
      target: tgt,
      proRated,
      actual: {
        leadsContacted: actualContacted,
        demosDone: actualDemos,
        dealsWon: actualWon,
        revenueWon: actualRevenue,
      },
      below50: {
        leadsContacted: actualContacted < proRated.leadsContacted * 0.5,
        demosDone: actualDemos < proRated.demosDone * 0.5,
        dealsWon: actualWon < proRated.dealsWon * 0.5,
        revenueWon: actualRevenue < proRated.revenueWon * 0.5,
      },
    };
  });

  const lostMap = {};
  allLeads
    .filter((l) => l.stage === 'Lost')
    .forEach((l) => {
      const reason = l.lostReason || 'Unspecified';
      lostMap[reason] = (lostMap[reason] || 0) + 1;
    });
  const lostReasons = Object.entries(lostMap).map(([reason, count]) => ({ reason, count }));

  return {
    marketingOnly: false,
    totalLeads: allLeads.length,
    bySource,
    byStage,
    byExecutive,
    funnel,
    followUps: {
      dueTodayCount: dueToday.length,
      overdueCount: overdueLeads.length,
      overdueByExec,
      completedThisWeek,
    },
    revenueByMonth,
    targetsVsActuals,
    daysPassed,
    daysInMonth,
    lostReasons,
    byCampaignUtm,
  };
}

export function getCrmDashboardKpis(nowDate = clock.now()) {
  const leads = db.get('crm_leads', []);
  const thisMonth = nowDate.toISOString().slice(0, 7);
  const todayStr = nowDate.toISOString().slice(0, 10);
  const weekAgoStr = new Date(nowDate.getTime() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const newThisMonth = leads.filter((l) => (l.createdAt || '').slice(0, 7) === thisMonth).length;
  const demosThisWeek = leads.filter(
    (l) => l.stage === 'Demo Scheduled' && (l.updatedAt || l.createdAt || '').slice(0, 10) >= weekAgoStr
  ).length;
  const wonThisMonthLeads = leads.filter(
    (l) => l.stage === 'Won' && (l.updatedAt || l.createdAt || '').slice(0, 7) === thisMonth
  );
  const revenueWonThisMonth = wonThisMonthLeads.reduce((s, l) => s + getLeadRevenue(l), 0);
  const totalWon = leads.filter((l) => l.stage === 'Won').length;
  const overallConversionPct = leads.length ? Math.round((totalWon / leads.length) * 100) : 0;
  const overdueFollowUps = leads.filter(
    (l) => l.nextFollowUpAt && l.nextFollowUpAt < todayStr && !['Won', 'Lost'].includes(l.stage)
  ).length;

  return {
    newThisMonth,
    demosThisWeek,
    wonThisMonth: wonThisMonthLeads.length,
    revenueWonThisMonth,
    overallConversionPct,
    overdueFollowUps,
  };
}
