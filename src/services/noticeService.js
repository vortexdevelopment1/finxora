import { ROLES } from '../constants/permissions';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import * as clientService from './clientService';
import * as db from './db';
import * as eriClient from './eri/eriClient';
import * as notificationService from './notificationService';
import * as returnService from './returnService';

export const NOTICE_SECTIONS = [
  '143(1)(a) Proposed Adjustment',
  '139(9) Defective',
  '245 Refund Adjustment',
  '142(1)',
  '143(2) Scrutiny',
  '148 Reassessment',
  '154 Rectification Order',
  'Demand',
];

export const NOTICE_STATUSES = ['Open', 'In progress', 'Response filed', 'Closed'];

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  return session;
}

export function getNoticeDaysLeft(dueDate) {
  if (!dueDate) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(`${dueDate}T00:00:00`).getTime();
  return Math.ceil((target - startToday) / (24 * 60 * 60 * 1000));
}

export function getNotices(filters = {}) {
  const session = requireSession();
  const isStaff = session.role === ROLES.STAFF;
  const all = db
    .get('notices', [])
    .filter((n) => n.tenantId === session.tenantId)
    .filter((n) => !isStaff || n.assignedTo === session.userId);

  return all.filter((n) => {
    if (filters.clientId && n.clientId !== filters.clientId) return false;
    if (filters.ay && n.ay !== filters.ay) return false;
    if (filters.status && n.status !== filters.status) return false;
    if (filters.section && n.section !== filters.section) return false;
    if (filters.assignedTo && n.assignedTo !== filters.assignedTo) return false;
    return true;
  });
}

export function getNoticeById(id) {
  const session = requireSession();
  const isStaff = session.role === ROLES.STAFF;
  const notice = db
    .get('notices', [])
    .find((n) => n.id === id && n.tenantId === session.tenantId);
  if (!notice) return null;
  if (isStaff && notice.assignedTo !== session.userId) return null;
  return notice;
}

export function createNotice({
  clientId,
  returnId = null,
  ay = 'AY 2025-26',
  section,
  din,
  issueDate,
  dueDate,
  source = 'Manual upload',
  assignedTo = null,
  priority = 'Medium',
  summary = '',
  dedupeKey = null,
}) {
  assertWritable();
  const session = requireSession();
  const all = db.get('notices', []);

  if (
    dedupeKey &&
    all.some((n) => n.tenantId === session.tenantId && n.dedupeKey === dedupeKey)
  ) {
    return null;
  }

  const now = new Date().toISOString();
  const notice = {
    id: db.generateId('ntc'),
    tenantId: session.tenantId,
    clientId,
    returnId,
    ay,
    section,
    din: din || `ITBA/DIN/${Math.floor(10000000 + Math.random() * 89999999)}`,
    issueDate: issueDate || now.slice(0, 10),
    dueDate: dueDate || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    source,
    status: 'Open',
    assignedTo: assignedTo || session.userId,
    priority,
    summary,
    responses: [],
    attachments: [],
    outcome: '',
    dedupeKey,
    history: [{ status: 'Open', by: session.name, at: now, note: `Notice recorded (${source})` }],
    createdAt: now,
    updatedAt: now,
  };

  db.set('notices', [notice, ...all]);
  auditService.log('notice_create', `Created ${section} notice (${notice.din})`);
  notificationService.add({
    type: 'warning',
    eventKey: 'notice_received',
    dedupeKey: `ntf_ntc_new_${notice.id}`,
    title: `New Notice: ${section}`,
    message: `Due by ${notice.dueDate} (${notice.din})`,
    link: `/filer/notices/${notice.id}`,
  });

  return notice;
}

/**
 * Auto-creates a 139(9) or Demand notice from M8 return processing outcomes (deduped).
 */
export function ensureNoticeFromOutcome(ret) {
  if (!ret?.processingOutcome) return null;
  const out = ret.processingOutcome;

  if (ret.status === 'Defective' || out.outcome?.includes('139(9)')) {
    return createNotice({
      clientId: ret.clientId,
      returnId: ret.id,
      ay: ret.ay,
      section: '139(9) Defective',
      source: 'Portal fetch',
      assignedTo: ret.preparedBy,
      priority: 'High',
      summary: out.defectReason || 'Defective return notice u/s 139(9).',
      dedupeKey: `auto_139_9_${ret.id}`,
    });
  }

  if (out.demandAmount > 0) {
    return createNotice({
      clientId: ret.clientId,
      returnId: ret.id,
      ay: ret.ay,
      section: 'Demand',
      source: 'Portal fetch',
      assignedTo: ret.preparedBy,
      priority: 'High',
      summary: `Demand of ₹${out.demandAmount.toLocaleString('en-IN')}: ${out.demandReason || ''}`,
      dedupeKey: `auto_demand_${ret.id}`,
    });
  }

  return null;
}

export async function fetchPortalNoticesForClient(clientId, ay = 'AY 2025-26') {
  const client = clientService.getClientById(clientId);
  if (!client) throw new Error('Client not found.');

  const fetched = await eriClient.getNotices({ pan: client.pan, ay });
  const created = [];
  for (const item of fetched) {
    const res = createNotice({
      clientId: client.id,
      ay: item.ay,
      section:
        NOTICE_SECTIONS.find((s) => s.startsWith(item.section)) || '143(1)(a) Proposed Adjustment',
      din: item.din,
      issueDate: item.issueDate,
      dueDate: item.dueDate,
      source: 'Portal fetch',
      assignedTo: client.assignedTo,
      priority: 'High',
      summary: item.summary,
      dedupeKey: `portal_${client.id}_${item.din}`,
    });
    if (res) created.push(res);
  }
  return created;
}

export function assignNotice(id, memberId) {
  const session = requireSession();
  const notice = getNoticeById(id);
  if (!notice) throw new Error('Notice not found.');
  const now = new Date().toISOString();
  const updated = db.update('notices', id, {
    assignedTo: memberId,
    status: notice.status === 'Open' ? 'In progress' : notice.status,
    history: [
      ...(notice.history || []),
      { status: notice.status, by: session.name, at: now, note: `Assigned to member ${memberId}` },
    ],
  });
  auditService.log('notice_assign', `Assigned notice ${notice.din} to ${memberId}`);
  return updated;
}

export async function fileNoticeResponse(id, { responseText, attachmentIds = [] }) {
  const session = requireSession();
  const notice = getNoticeById(id);
  if (!notice) throw new Error('Notice not found.');
  if (!responseText?.trim()) throw new Error('Response text is required.');

  const client = clientService.getClientById(notice.clientId);
  const res = await eriClient.submitNoticeResponse({
    returnId: notice.returnId,
    pan: client?.pan || '',
    din: notice.din,
    responseText,
  });

  const now = res.filedAt || new Date().toISOString();
  const respEntry = {
    id: db.generateId('nresp'),
    by: session.name,
    text: responseText.trim(),
    attachmentIds,
    referenceNumber: res.referenceNumber,
    at: now,
  };

  const updated = db.update('notices', id, {
    status: 'Response filed',
    responses: [...(notice.responses || []), respEntry],
    history: [
      ...(notice.history || []),
      {
        status: 'Response filed',
        by: session.name,
        at: now,
        note: `Filed via ERI (Ref: ${res.referenceNumber})`,
      },
    ],
  });
  auditService.log('notice_response_filed', `Filed response for ${notice.din} (Ref: ${res.referenceNumber})`);
  return updated;
}

export function fileRectification154(id, reason) {
  const session = requireSession();
  const notice = getNoticeById(id);
  if (!notice) throw new Error('Notice not found.');

  const now = new Date().toISOString();
  const ref = `RECT154-${Date.now().toString().slice(-6)}`;
  const updated = db.update('notices', id, {
    status: 'Response filed',
    history: [
      ...(notice.history || []),
      {
        status: 'Response filed',
        by: session.name,
        at: now,
        note: `Filed rectification u/s 154 (${ref}): ${reason || 'Mistake apparent from record'}`,
      },
    ],
  });
  auditService.log('notice_rectification_154', `Filed u/s 154 rectification for ${notice.din}`);
  return updated;
}

export function createRevisedReturnFromNotice(id) {
  const session = requireSession();
  const notice = getNoticeById(id);
  if (!notice) throw new Error('Notice not found.');

  const created = returnService.createReturn({
    clientId: notice.clientId,
    ay: notice.ay,
    returnType: 'Revised',
    itrForm: 'ITR-1',
  });

  const now = new Date().toISOString();
  db.update('notices', id, {
    status: 'In progress',
    returnId: created.id,
    history: [
      ...(notice.history || []),
      {
        status: 'In progress',
        by: session.name,
        at: now,
        note: `Created Revised return (${created.id})`,
      },
    ],
  });
  auditService.log('notice_revised_return', `Created Revised return ${created.id} from notice ${notice.din}`);
  return created;
}

export function closeNotice(id, outcome) {
  const session = requireSession();
  const notice = getNoticeById(id);
  if (!notice) throw new Error('Notice not found.');

  const now = new Date().toISOString();
  const updated = db.update('notices', id, {
    status: 'Closed',
    outcome: outcome || 'Resolved',
    history: [
      ...(notice.history || []),
      { status: 'Closed', by: session.name, at: now, note: `Closed: ${outcome || 'Resolved'}` },
    ],
  });
  auditService.log('notice_close', `Closed notice ${notice.din}`);
  return updated;
}
