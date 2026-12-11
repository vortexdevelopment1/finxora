import * as clock from '../../utils/clock';
import { getAdminRoles, hasAdminPermission } from '../admin/staffRoleService';
import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as blobStore from '../blobStore';
import * as db from '../db';
import { validateDocumentFile } from '../documentService';
import * as notificationService from '../notificationService';

export const TICKET_CATEGORIES = [
  'Filing / ERI',
  'E-verification',
  'Refund & status',
  'Tax computation',
  'Billing & subscription',
  'Account & login',
  'Bug',
  'Feature request',
  'Other',
];

export const TICKET_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

export const TICKET_STATUSES = [
  'New',
  'Assigned',
  'In Progress',
  'Waiting for Customer',
  'Escalated',
  'Resolved',
  'Closed',
];

export const TICKET_SOURCES = ['In-app', 'Email', 'WhatsApp', 'Staff'];

export const SUPPORT_TEAMS = ['L1', 'Billing'];

export const DEFAULT_SLA_POLICIES = {
  Urgent: { firstResponseHours: 1, resolutionHours: 4 },
  High: { firstResponseHours: 4, resolutionHours: 24 },
  Medium: { firstResponseHours: 8, resolutionHours: 72 },
  Low: { firstResponseHours: 24, resolutionHours: 120 },
};

export const DEFAULT_ASSIGNMENT_RULES = [
  {
    id: 'rule_billing',
    name: 'Billing & Subscription to Billing Team',
    category: 'Billing & subscription',
    priority: '',
    plan: '',
    team: 'Billing',
    method: 'least_open',
    enabled: true,
  },
  {
    id: 'rule_enterprise_urgent',
    name: 'Enterprise Urgent/High to L1',
    category: '',
    priority: 'Urgent',
    plan: 'Enterprise',
    team: 'L1',
    method: 'least_open',
    enabled: true,
  },
  {
    id: 'rule_default_l1',
    name: 'Default Support Queue (Round-Robin L1)',
    category: '',
    priority: '',
    plan: '',
    team: 'L1',
    method: 'round_robin',
    enabled: true,
  },
];

export const DEFAULT_SAVED_REPLIES = [
  {
    id: 'sr_everify',
    title: 'Aadhaar OTP E-Verification Steps',
    body: 'Hello {{firmName}} team, regarding ticket {{ticketId}}: please verify that the taxpayer Aadhaar is linked with PAN and retry Aadhaar OTP from Returns > E-Verify. Regards, {{agentName}}.',
  },
  {
    id: 'sr_billing',
    title: 'Billing & GST Invoice Confirmation',
    body: 'Hi {{firmName}}, we checked your subscription on ticket {{ticketId}}. You can download the GST invoice directly from Billing > History. Let us know if you need anything else! – {{agentName}}',
  },
  {
    id: 'sr_waiting',
    title: 'Requesting Screenshot / JSON',
    body: 'Dear {{firmName}}, for ticket {{ticketId}}, please attach the ITR JSON or error screenshot so we can investigate further. – {{agentName}}',
  },
];

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getSlaPolicies() {
  const saved = db.get('support_sla_policies', null);
  return saved ? { ...DEFAULT_SLA_POLICIES, ...saved } : { ...DEFAULT_SLA_POLICIES };
}

export function saveSlaPolicies(next) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  db.set('support_sla_policies', next);
  auditService.log('support_sla_updated', 'Updated SLA policies', null, {
    entity: 'Support SLA Policies',
  });
  return next;
}

export function getAssignmentRules() {
  const saved = db.get('support_assignment_rules', null);
  return Array.isArray(saved) && saved.length > 0 ? saved : [...DEFAULT_ASSIGNMENT_RULES];
}

export function saveAssignmentRules(rules) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  db.set('support_assignment_rules', rules);
  auditService.log('support_rules_updated', `Saved ${rules.length} assignment rules`, null, {
    entity: 'Assignment Rules',
  });
  return rules;
}

export function getSavedReplies() {
  const saved = db.get('support_saved_replies', null);
  return Array.isArray(saved) ? saved : [...DEFAULT_SAVED_REPLIES];
}

export function saveSavedReply({ id, title, body }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  if (!title?.trim() || !body?.trim()) throw new Error('Title and body are required.');
  const list = getSavedReplies();
  if (id) {
    const next = list.map((r) => (r.id === id ? { ...r, title: title.trim(), body: body.trim() } : r));
    db.set('support_saved_replies', next);
    return next;
  }
  const next = [{ id: db.generateId('sr'), title: title.trim(), body: body.trim() }, ...list];
  db.set('support_saved_replies', next);
  return next;
}

export function deleteSavedReply(id) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  const next = getSavedReplies().filter((r) => r.id !== id);
  db.set('support_saved_replies', next);
  return next;
}

export function renderSavedReply(body, { firmName = '', ticketId = '', agentName = '' }) {
  return String(body || '')
    .replace(/\{\{\s*firmName\s*\}\}/g, firmName)
    .replace(/\{\{\s*ticketId\s*\}\}/g, ticketId)
    .replace(/\{\{\s*agentName\s*\}\}/g, agentName);
}

export function computeTicketSla(ticket, nowTimeMs = clock.nowMs()) {
  const policies = getSlaPolicies();
  const pol = policies[ticket.priority] || policies.Medium;
  const createdMs = new Date(ticket.createdAt).getTime();

  const extraPaused =
    ticket.status === 'Waiting for Customer' && ticket.waitingSince
      ? Math.max(0, nowTimeMs - new Date(ticket.waitingSince).getTime())
      : 0;
  const totalPausedMs = (Number(ticket.pausedMs) || 0) + extraPaused;

  const evalMetric = (targetHours, doneAt) => {
    const targetMs = targetHours * 60 * 60 * 1000;
    const endMs = doneAt ? new Date(doneAt).getTime() : nowTimeMs;
    const elapsedMs = Math.max(0, endMs - createdMs - totalPausedMs);
    const pct = targetMs > 0 ? Math.round((elapsedMs / targetMs) * 100) : 0;
    const remainingMs = targetMs - elapsedMs;
    const state = doneAt
      ? elapsedMs <= targetMs
        ? 'met'
        : 'red'
      : pct >= 100
        ? 'red'
        : pct >= 80
          ? 'amber'
          : 'green';
    return {
      targetMs,
      elapsedMs,
      remainingMs,
      pct,
      state,
      met: Boolean(doneAt && elapsedMs <= targetMs),
      breached: pct >= 100 && !doneAt,
      paused: ticket.status === 'Waiting for Customer' && !doneAt,
    };
  };

  return {
    firstResponse: evalMetric(pol.firstResponseHours, ticket.firstResponseAt),
    resolution: evalMetric(
      pol.resolutionHours,
      ticket.resolvedAt || (ticket.status === 'Closed' ? ticket.closedAt || ticket.updatedAt : null)
    ),
    paused: ticket.status === 'Waiting for Customer',
  };
}

function getSupportManagers() {
  return db
    .get('users', [])
    .filter(
      (u) =>
        u.portal === 'admin' &&
        u.status !== 'Deactivated' &&
        (u.adminRoles || []).includes('role_support_manager')
    );
}

function getActiveTeamAgents(team) {
  return db
    .get('users', [])
    .filter(
      (u) =>
        u.portal === 'admin' &&
        u.status !== 'Deactivated' &&
        (u.supportTeam === team ||
          (team === 'L1' && (u.adminRoles || []).includes('role_support_agent')) ||
          (team === 'Billing' && (u.adminRoles || []).includes('role_finance')))
    );
}

export function assignTicketByRules(ticketData, existingTickets = null) {
  const rules = getAssignmentRules().filter((r) => r.enabled !== false);
  const tenant = db.get('tenants', []).find((t) => t.id === ticketData.tenantId);
  const plan = tenant?.plan || '';

  const matchedRule = rules.find((r) => {
    if (r.category && r.category !== ticketData.category) return false;
    if (r.priority && r.priority !== ticketData.priority) return false;
    if (r.plan && r.plan !== plan) return false;
    return true;
  });

  if (!matchedRule) {
    return { assignedTo: null, assignedToName: null, team: 'L1', status: 'New', ruleId: null };
  }

  const agents = getActiveTeamAgents(matchedRule.team);
  if (agents.length === 0) {
    return {
      assignedTo: null,
      assignedToName: null,
      team: matchedRule.team,
      status: 'New',
      ruleId: matchedRule.id,
    };
  }

  let picked = null;
  if (matchedRule.method === 'least_open') {
    const allTickets = existingTickets || db.get('support_tickets', []);
    const openCounts = Object.fromEntries(
      agents.map((a) => [
        a.id,
        allTickets.filter(
          (t) => t.assignedTo === a.id && !['Resolved', 'Closed'].includes(t.status)
        ).length,
      ])
    );
    picked = [...agents].sort((a, b) => openCounts[a.id] - openCounts[b.id])[0];
  } else {
    const cursors = db.get('support_rr_cursors', {});
    const idx = Number(cursors[matchedRule.id] || 0) % agents.length;
    picked = agents[idx];
    db.set('support_rr_cursors', { ...cursors, [matchedRule.id]: idx + 1 });
  }

  return {
    assignedTo: picked.id,
    assignedToName: picked.name,
    team: matchedRule.team,
    status: 'Assigned',
    ruleId: matchedRule.id,
  };
}

export function evaluateTicketSlasAndAutoClose() {
  const tickets = db.get('support_tickets', []);
  if (tickets.length === 0) return tickets;

  const nowDate = clock.now();
  const nowTimeMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const managers = getSupportManagers();
  let changed = false;

  const nextTickets = tickets.map((t) => {
    let updated = t;

    // 7-day auto-close for Resolved tickets
    if (t.status === 'Resolved' && t.resolvedAt) {
      const resolvedMs = new Date(t.resolvedAt).getTime();
      if (nowTimeMs - resolvedMs >= SEVEN_DAYS_MS) {
        changed = true;
        updated = {
          ...t,
          status: 'Closed',
          closedAt: nowIso,
          updatedAt: nowIso,
          messages: [
            ...(t.messages || []),
            {
              id: db.generateId('tmsg'),
              authorId: 'system',
              authorName: 'System',
              authorType: 'system',
              internal: false,
              body: 'Ticket automatically closed 7 days after resolution.',
              attachments: [],
              createdAt: nowIso,
            },
          ],
        };
        auditService.log('ticket_auto_closed', `Auto-closed ticket ${t.id} after 7 days`, null, {
          entity: `Ticket (${t.id})`,
          beforeAfter: 'Resolved → Closed',
        });
        return updated;
      }
    }

    if (['Resolved', 'Closed', 'Waiting for Customer'].includes(t.status)) {
      return updated;
    }

    const sla = computeTicketSla(t, nowTimeMs);

    // At-risk notification at >= 80% (< 100%)
    ['firstResponse', 'resolution'].forEach((metric) => {
      const m = sla[metric];
      if (!m.met && m.pct >= 80 && m.pct < 100 && t.assignedTo) {
        notificationService.add({
          type: 'warning',
          dedupeKey: `sla_atrisk_${t.id}_${metric}`,
          title: `SLA At Risk (${metric === 'firstResponse' ? 'First Response' : 'Resolution'})`,
          message: `${t.id} (${t.subject}) reached ${m.pct}% of SLA target.`,
          link: `/admin/tickets/${t.id}`,
          userId: t.assignedTo,
          tenantId: null,
        });
      }
      if (m.breached) {
        if (updated.status !== 'Escalated') {
          changed = true;
          updated = {
            ...updated,
            status: 'Escalated',
            escalatedAt: nowIso,
            updatedAt: nowIso,
          };
          auditService.log('ticket_sla_escalated', `Ticket ${t.id} breached ${metric} SLA`, null, {
            entity: `Ticket (${t.id})`,
            beforeAfter: `${t.status} → Escalated`,
          });
        }
        managers.forEach((mgr) => {
          notificationService.add({
            type: 'danger',
            dedupeKey: `sla_breach_${t.id}_${metric}_${mgr.id}`,
            title: `SLA Breached: ${t.id}`,
            message: `${t.subject} breached ${metric === 'firstResponse' ? 'First Response' : 'Resolution'} SLA.`,
            link: `/admin/tickets/${t.id}`,
            userId: mgr.id,
            tenantId: null,
          });
        });
      }
    });

    return updated;
  });

  if (changed) {
    db.set('support_tickets', nextTickets);
  }
  return nextTickets;
}

async function storeAttachments(files = []) {
  const saved = [];
  for (const file of files) {
    const err = validateDocumentFile(file);
    if (err) throw new Error(err);
    const blobKey = db.generateId('tblob');
    await blobStore.putBlob(blobKey, file);
    saved.push({
      id: db.generateId('tatt'),
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: Number(file.size) || 0,
      blobKey,
    });
  }
  return saved;
}

function generateTicketId() {
  const existing = db.get('support_tickets', []);
  return `TKT-${1001 + existing.length}`;
}

export async function createTicket({
  tenantId = null,
  subject,
  description,
  category = 'Other',
  priority = 'Medium',
  source = 'In-app',
  linkedClientId = null,
  linkedReturnId = null,
  files = [],
}) {
  const session = getSession();
  if (!session) throw new Error('Authentication required.');
  if (!subject?.trim() || !description?.trim()) {
    throw new Error('Subject and description are required.');
  }

  const resolvedTenantId = session.portal === 'admin' ? tenantId : session.tenantId;
  if (!resolvedTenantId) throw new Error('Firm / tenant is required.');

  const tenant = db.get('tenants', []).find((t) => t.id === resolvedTenantId);
  const attachments = await storeAttachments(files);
  const allTickets = db.get('support_tickets', []);
  const assignment = assignTicketByRules(
    { tenantId: resolvedTenantId, category, priority },
    allTickets
  );

  const nowIso = clock.nowIso();
  const ticket = {
    id: generateTicketId(),
    tenantId: resolvedTenantId,
    firmName: tenant?.firmName || resolvedTenantId,
    createdByUserId: session.userId,
    createdByName: session.name,
    subject: subject.trim(),
    description: description.trim(),
    category,
    priority,
    status: assignment.status,
    source,
    team: assignment.team,
    assignedTo: assignment.assignedTo,
    assignedToName: assignment.assignedToName,
    linkedClientId: linkedClientId || null,
    linkedReturnId: linkedReturnId || null,
    pausedMs: 0,
    waitingSince: null,
    firstResponseAt: null,
    resolvedAt: null,
    closedAt: null,
    mergedIntoId: null,
    csat: null,
    messages: [
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: session.portal === 'admin' ? 'agent' : 'filer',
        internal: false,
        body: description.trim(),
        attachments,
        createdAt: nowIso,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.set('support_tickets', [ticket, ...allTickets]);
  auditService.log('ticket_created', `Created ${ticket.id} (${category} / ${priority})`, null, {
    entity: `Ticket (${ticket.id})`,
  });

  if (ticket.assignedTo) {
    notificationService.add({
      type: 'info',
      dedupeKey: `ticket_assigned_${ticket.id}_${ticket.assignedTo}`,
      title: `Ticket Assigned: ${ticket.id}`,
      message: `${ticket.firmName}: ${ticket.subject}`,
      link: `/admin/tickets/${ticket.id}`,
      userId: ticket.assignedTo,
      tenantId: null,
    });
  }

  return ticket;
}

export async function simulateInboundTicket(channel = 'Email') {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Create')) {
    throw new Error('Access denied: missing Tickets (Create) permission.');
  }
  const tenants = db.get('tenants', []);
  const tenant = tenants[Math.floor(Math.random() * tenants.length)];
  const subjects =
    channel === 'Email'
      ? ['Unable to download computation PDF', 'Form 16 import failing for client', 'GST invoice query']
      : ['Urgent: Aadhaar OTP not arriving', 'Need help with ITR-2 capital gains', 'Refund status stuck'];

  return createTicket({
    tenantId: tenant.id,
    subject: subjects[Math.floor(Math.random() * subjects.length)],
    description: `Inbound ${channel} message received from ${tenant.firmName}.`,
    category: channel === 'Email' ? 'Billing & subscription' : 'E-verification',
    priority: channel === 'WhatsApp' ? 'High' : 'Medium',
    source: channel,
  });
}

// --- Filer-side read/write (strictly strips internal notes) ---

function stripInternalForFiler(ticket) {
  if (!ticket) return null;
  return {
    ...ticket,
    messages: (ticket.messages || []).filter((m) => !m.internal),
  };
}

export function getFilerTickets() {
  const session = getSession();
  if (!session?.tenantId || session.portal === 'admin') return [];
  const all = evaluateTicketSlasAndAutoClose();
  return all
    .filter((t) => t.tenantId === session.tenantId)
    .map(stripInternalForFiler);
}

export function getFilerTicketById(ticketId) {
  const session = getSession();
  if (!session?.tenantId || session.portal === 'admin') return null;
  const all = evaluateTicketSlasAndAutoClose();
  const found = all.find((t) => t.id === ticketId && t.tenantId === session.tenantId);
  return stripInternalForFiler(found);
}

export async function addFilerReply(ticketId, { body, files = [] }) {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  if (!body?.trim() && files.length === 0) throw new Error('Reply text or attachment required.');

  const all = db.get('support_tickets', []);
  const idx = all.findIndex((t) => t.id === ticketId && t.tenantId === session.tenantId);
  if (idx === -1) throw new Error('Ticket not found.');

  const t = all[idx];
  const nowIso = clock.nowIso();
  const attachments = await storeAttachments(files);

  let pausedMs = Number(t.pausedMs) || 0;
  if (t.status === 'Waiting for Customer' && t.waitingSince) {
    pausedMs += Math.max(0, clock.nowMs() - new Date(t.waitingSince).getTime());
  }

  const nextStatus = t.status === 'Waiting for Customer' ? 'In Progress' : t.status;
  const updated = {
    ...t,
    status: nextStatus,
    pausedMs,
    waitingSince: null,
    updatedAt: nowIso,
    messages: [
      ...(t.messages || []),
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: 'filer',
        internal: false,
        body: body.trim(),
        attachments,
        createdAt: nowIso,
      },
    ],
  };

  all[idx] = updated;
  db.set('support_tickets', all);
  auditService.log('ticket_filer_reply', `Filer replied on ${ticketId}`, null, {
    entity: `Ticket (${ticketId})`,
  });
  return stripInternalForFiler(updated);
}

export function reopenFilerTicket(ticketId, reason = '') {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  const all = evaluateTicketSlasAndAutoClose();
  const idx = all.findIndex((t) => t.id === ticketId && t.tenantId === session.tenantId);
  if (idx === -1) throw new Error('Ticket not found.');

  const t = all[idx];
  if (t.status !== 'Resolved') {
    throw new Error('Only Resolved tickets can be reopened (within 7 days).');
  }
  const resolvedMs = new Date(t.resolvedAt || t.updatedAt).getTime();
  if (clock.nowMs() - resolvedMs > SEVEN_DAYS_MS) {
    throw new Error('Reopen window expired (allowed only within 7 days of resolution).');
  }

  const nowIso = clock.nowIso();
  const updated = {
    ...t,
    status: 'In Progress',
    resolvedAt: null,
    updatedAt: nowIso,
    messages: [
      ...(t.messages || []),
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: 'filer',
        internal: false,
        body: reason.trim() ? `Reopened by Filer: ${reason.trim()}` : 'Ticket reopened by Filer.',
        attachments: [],
        createdAt: nowIso,
      },
    ],
  };

  all[idx] = updated;
  db.set('support_tickets', all);
  auditService.log('ticket_reopened', `Reopened ticket ${ticketId}`, null, {
    entity: `Ticket (${ticketId})`,
    beforeAfter: 'Resolved → In Progress',
  });
  return stripInternalForFiler(updated);
}

export function submitCsat(ticketId, { rating, comment = '' }) {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  const numRating = Number(rating);
  if (!numRating || numRating < 1 || numRating > 5) {
    throw new Error('Rating must be between 1 and 5 stars.');
  }

  const all = db.get('support_tickets', []);
  const idx = all.findIndex((t) => t.id === ticketId && t.tenantId === session.tenantId);
  if (idx === -1) throw new Error('Ticket not found.');
  if (!['Resolved', 'Closed'].includes(all[idx].status)) {
    throw new Error('CSAT rating can be submitted after ticket is Resolved.');
  }

  const updated = {
    ...all[idx],
    csat: {
      rating: numRating,
      comment: comment.trim(),
      submittedBy: session.name,
      submittedAt: clock.nowIso(),
    },
    updatedAt: clock.nowIso(),
  };
  all[idx] = updated;
  db.set('support_tickets', all);
  auditService.log('ticket_csat', `Submitted ${numRating}-star CSAT on ${ticketId}`, null, {
    entity: `Ticket (${ticketId})`,
  });
  return stripInternalForFiler(updated);
}

// --- Admin-side operations ---

function isAssignedOnlyAgent(session) {
  if (!session || session.portal !== 'admin') return false;
  const roleIds = session.adminRoles || [];
  if (
    roleIds.includes('role_super_admin') ||
    roleIds.includes('role_support_manager') ||
    session.role === 'Super Admin'
  ) {
    return false;
  }
  const roles = getAdminRoles().filter((r) => r.active && roleIds.includes(r.id));
  return roles.every((r) => r.scope === 'Assigned to me');
}

export function getAdminTickets({ view = 'all', team = '', search = '' } = {}) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'View')) {
    throw new Error('Access denied: missing Tickets (View) permission.');
  }

  const all = evaluateTicketSlasAndAutoClose();
  const restrictedToMe = isAssignedOnlyAgent(session);
  const nowTimeMs = clock.nowMs();
  const q = search.trim().toLowerCase();

  return all
    .map((t) => ({ ...t, sla: computeTicketSla(t, nowTimeMs) }))
    .filter((t) => {
      if (restrictedToMe && t.assignedTo !== session.userId) return false;
      if (team && t.team !== team) return false;
      if (view === 'unassigned' && t.assignedTo) return false;
      if (view === 'mine' && t.assignedTo !== session.userId) return false;
      if (view === 'overdue') {
        const isOpen = !['Resolved', 'Closed'].includes(t.status);
        if (!isOpen || (t.sla.firstResponse.state !== 'red' && t.sla.resolution.state !== 'red')) {
          return false;
        }
      }
      if (view === 'at_risk') {
        const isOpen = !['Resolved', 'Closed'].includes(t.status);
        const atRisk =
          t.sla.firstResponse.state === 'amber' || t.sla.resolution.state === 'amber';
        if (!isOpen || !atRisk) return false;
      }
      if (q) {
        const hay = `${t.id} ${t.firmName} ${t.subject} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
}

export function getAdminTicketById(ticketId) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'View')) {
    throw new Error('Access denied: missing Tickets (View) permission.');
  }
  const all = evaluateTicketSlasAndAutoClose();
  const t = all.find((x) => x.id === ticketId);
  if (!t) return null;
  if (isAssignedOnlyAgent(session) && t.assignedTo !== session.userId) {
    throw new Error('Access denied: Support Agents can only view tickets assigned to them.');
  }
  return { ...t, sla: computeTicketSla(t, clock.nowMs()) };
}

export async function addAdminReply(ticketId, { body, internal = false, files = [] }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  if (!body?.trim() && files.length === 0) throw new Error('Message body is required.');

  const all = db.get('support_tickets', []);
  const idx = all.findIndex((t) => t.id === ticketId);
  if (idx === -1) throw new Error('Ticket not found.');

  const t = all[idx];
  const nowIso = clock.nowIso();
  const attachments = await storeAttachments(files);

  const updated = {
    ...t,
    firstResponseAt: !internal && !t.firstResponseAt ? nowIso : t.firstResponseAt,
    status: !internal && t.status === 'Assigned' ? 'In Progress' : t.status,
    updatedAt: nowIso,
    messages: [
      ...(t.messages || []),
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: 'agent',
        internal: Boolean(internal),
        body: body.trim(),
        attachments,
        createdAt: nowIso,
      },
    ],
  };

  all[idx] = updated;
  db.set('support_tickets', all);
  auditService.log(
    internal ? 'ticket_internal_note' : 'ticket_public_reply',
    `${internal ? 'Added internal note' : 'Replied'} on ${ticketId}`,
    null,
    { entity: `Ticket (${ticketId})` }
  );
  return getAdminTicketById(ticketId);
}

export function updateTicketMeta(ticketId, { status, priority, assignedTo, team }) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }

  const all = db.get('support_tickets', []);
  const idx = all.findIndex((t) => t.id === ticketId);
  if (idx === -1) throw new Error('Ticket not found.');

  const t = all[idx];
  const nowIso = clock.nowIso();
  const nowTimeMs = clock.nowMs();

  let pausedMs = Number(t.pausedMs) || 0;
  let waitingSince = t.waitingSince || null;

  if (status && status !== t.status) {
    if (t.status === 'Waiting for Customer' && t.waitingSince) {
      pausedMs += Math.max(0, nowTimeMs - new Date(t.waitingSince).getTime());
      waitingSince = null;
    } else if (status === 'Waiting for Customer') {
      waitingSince = nowIso;
    }
  }

  let assignedToName = t.assignedToName;
  if (assignedTo !== undefined && assignedTo !== t.assignedTo) {
    if (!hasAdminPermission(session, 'Tickets', 'Assign')) {
      throw new Error('Access denied: missing Tickets (Assign) permission.');
    }
    const agent = db.get('users', []).find((u) => u.id === assignedTo);
    assignedToName = agent?.name || null;
  }

  const nextStatus =
    status ||
    (assignedTo && t.status === 'New' ? 'Assigned' : t.status);

  const updated = {
    ...t,
    status: nextStatus,
    priority: priority || t.priority,
    team: team || t.team,
    assignedTo: assignedTo !== undefined ? assignedTo : t.assignedTo,
    assignedToName,
    pausedMs,
    waitingSince,
    resolvedAt: nextStatus === 'Resolved' && !t.resolvedAt ? nowIso : t.resolvedAt,
    closedAt: nextStatus === 'Closed' && !t.closedAt ? nowIso : t.closedAt,
    updatedAt: nowIso,
  };

  all[idx] = updated;
  db.set('support_tickets', all);

  auditService.log('ticket_updated', `Updated ${ticketId} metadata`, null, {
    entity: `Ticket (${ticketId})`,
    beforeAfter: `status: ${t.status}→${updated.status}, priority: ${t.priority}→${updated.priority}`,
  });

  if (assignedTo && assignedTo !== t.assignedTo) {
    notificationService.add({
      type: 'info',
      dedupeKey: `ticket_reassigned_${ticketId}_${assignedTo}_${nowIso}`,
      title: `Ticket Transferred: ${ticketId}`,
      message: `${t.firmName}: ${t.subject}`,
      link: `/admin/tickets/${ticketId}`,
      userId: assignedTo,
      tenantId: null,
    });
  }

  return getAdminTicketById(ticketId);
}

export function mergeTickets(sourceTicketId, targetTicketId) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tickets', 'Edit')) {
    throw new Error('Access denied: missing Tickets (Edit) permission.');
  }
  if (sourceTicketId === targetTicketId) {
    throw new Error('Cannot merge a ticket into itself.');
  }

  const all = db.get('support_tickets', []);
  const srcIdx = all.findIndex((t) => t.id === sourceTicketId);
  const tgtIdx = all.findIndex((t) => t.id === targetTicketId);
  if (srcIdx === -1 || tgtIdx === -1) throw new Error('Source or target ticket not found.');

  const nowIso = clock.nowIso();
  const src = all[srcIdx];
  const tgt = all[tgtIdx];

  all[srcIdx] = {
    ...src,
    status: 'Closed',
    closedAt: nowIso,
    mergedIntoId: tgt.id,
    updatedAt: nowIso,
    messages: [
      ...(src.messages || []),
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: 'system',
        internal: false,
        body: `Duplicate ticket merged into ${tgt.id}.`,
        attachments: [],
        createdAt: nowIso,
      },
    ],
  };

  all[tgtIdx] = {
    ...tgt,
    updatedAt: nowIso,
    messages: [
      ...(tgt.messages || []),
      {
        id: db.generateId('tmsg'),
        authorId: session.userId,
        authorName: session.name,
        authorType: 'agent',
        internal: true,
        body: `Merged duplicate ticket ${src.id} (${src.subject}) into this ticket.`,
        attachments: [],
        createdAt: nowIso,
      },
    ],
  };

  db.set('support_tickets', all);
  auditService.log('ticket_merged', `Merged ${src.id} into ${tgt.id}`, null, {
    entity: `Ticket (${src.id})`,
    beforeAfter: `mergedInto: ${tgt.id}`,
  });

  return { source: all[srcIdx], target: all[tgtIdx] };
}

export function getSupportReports() {
  const tickets = evaluateTicketSlasAndAutoClose();
  const nowTimeMs = clock.nowMs();
  const enriched = tickets.map((t) => ({ ...t, sla: computeTicketSla(t, nowTimeMs) }));

  const openTickets = enriched.filter((t) => !['Resolved', 'Closed'].includes(t.status));
  const overdueTickets = openTickets.filter(
    (t) => t.sla.firstResponse.state === 'red' || t.sla.resolution.state === 'red'
  );

  const frResponded = enriched.filter((t) => t.firstResponseAt);
  const frMet = frResponded.filter((t) => t.sla.firstResponse.met);
  const resDone = enriched.filter((t) => ['Resolved', 'Closed'].includes(t.status));
  const resMet = resDone.filter((t) => t.sla.resolution.met);

  const frCompliance = frResponded.length ? Math.round((frMet.length / frResponded.length) * 100) : 100;
  const resCompliance = resDone.length ? Math.round((resMet.length / resDone.length) * 100) : 100;

  const csatList = enriched.filter((t) => t.csat?.rating);
  const avgCsat = csatList.length
    ? Number((csatList.reduce((s, t) => s + t.csat.rating, 0) / csatList.length).toFixed(2))
    : 0;

  const agents = db.get('users', []).filter((u) => u.portal === 'admin' && (u.adminRoles || []).some((r) => ['role_support_agent', 'role_support_manager', 'role_finance'].includes(r)));
  const agentPerformance = agents.map((a) => {
    const mine = enriched.filter((t) => t.assignedTo === a.id);
    const resolved = mine.filter((t) => ['Resolved', 'Closed'].includes(t.status));
    const frMine = mine.filter((t) => t.firstResponseAt);
    const avgFrHrs = frMine.length
      ? Number((frMine.reduce((s, t) => s + t.sla.firstResponse.elapsedMs, 0) / frMine.length / 3600000).toFixed(1))
      : 0;
    const avgResHrs = resolved.length
      ? Number((resolved.reduce((s, t) => s + t.sla.resolution.elapsedMs, 0) / resolved.length / 3600000).toFixed(1))
      : 0;
    const csatMine = mine.filter((t) => t.csat?.rating);
    const agentCsat = csatMine.length
      ? Number((csatMine.reduce((s, t) => s + t.csat.rating, 0) / csatMine.length).toFixed(2))
      : 0;
    return {
      agentId: a.id,
      name: a.name,
      team: a.supportTeam || 'L1',
      assigned: mine.length,
      resolved: resolved.length,
      avgFirstResponseHrs: avgFrHrs,
      avgResolutionHrs: avgResHrs,
      avgCsat: agentCsat,
    };
  });

  const catCounts = {};
  enriched.forEach((t) => {
    catCounts[t.category] = (catCounts[t.category] || 0) + 1;
  });
  const topCategories = Object.entries(catCounts)
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return {
    kpis: {
      total: enriched.length,
      open: openTickets.length,
      overdue: overdueTickets.length,
      frCompliance,
      resCompliance,
      avgCsat,
    },
    agentPerformance,
    topCategories,
    csatRatings: csatList.map((t) => ({
      ticketId: t.id,
      firmName: t.firmName,
      rating: t.csat.rating,
      comment: t.csat.comment,
      date: t.csat.submittedAt?.slice(0, 10) || '',
    })),
  };
}
