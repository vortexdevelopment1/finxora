import { getUpcomingDueDates } from '../constants/dueDates';
import { getSession } from './authService';
import * as db from './db';

export const NOTIFICATION_EVENTS = [
  { key: 'return_filed', label: 'Return Filed' },
  { key: 'filing_failed', label: 'Filing Failed' },
  { key: 'verification_pending', label: 'Verification Pending (≤ 5 days)' },
  { key: 'return_verified', label: 'Return E-Verified' },
  { key: 'refund_issued', label: 'Refund Issued' },
  { key: 'demand_raised', label: 'Demand Raised u/s 143(1)' },
  { key: 'due_date_reminder', label: 'Statutory Due Date (≤ 7 days)' },
  { key: 'approved_unfiled', label: 'Approved Return Unfiled (≥ 3 days)' },
  { key: 'notice_received', label: 'New Notice Received' },
  { key: 'notice_overdue', label: 'Notice Due / Overdue' },
  { key: 'task_assigned', label: 'Task Assigned' },
  { key: 'task_overdue', label: 'Task Overdue' },
];

export function getDefaultPreferences() {
  const prefs = {};
  NOTIFICATION_EVENTS.forEach((ev) => {
    prefs[ev.key] = { inApp: true, email: true, whatsapp: false };
  });
  return prefs;
}

export function getPreferences() {
  const session = getSession();
  if (!session?.userId) return getDefaultPreferences();
  const map = db.get('notification_prefs', {});
  return { ...getDefaultPreferences(), ...(map[session.userId] || {}) };
}

export function savePreferences(nextPrefs) {
  const session = getSession();
  if (!session?.userId) return nextPrefs;
  const map = db.get('notification_prefs', {});
  map[session.userId] = nextPrefs;
  db.set('notification_prefs', map);
  return nextPrefs;
}

export function add({
  type = 'info',
  eventKey = null,
  dedupeKey = null,
  title,
  message = '',
  returnId = null,
  link = null,
  userId = null,
  tenantId = null,
}) {
  const session = getSession();
  const targetUserId = userId ?? session?.userId ?? null;
  const targetTenantId = tenantId ?? session?.tenantId ?? null;
  const all = db.get('notifications', []);

  if (
    dedupeKey &&
    all.some((n) => n.dedupeKey === dedupeKey && n.tenantId === targetTenantId && n.userId === targetUserId)
  ) {
    return null;
  }

  const entry = {
    id: db.generateId('ntf'),
    tenantId: targetTenantId,
    userId: targetUserId,
    returnId,
    link: link || (returnId ? `/filer/returns/${returnId}` : null),
    eventKey,
    dedupeKey,
    type,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.set('notifications', [entry, ...all]);
  return entry;
}

export function list({ returnId = null, type = '', unreadOnly = false } = {}) {
  const session = getSession();
  if (!session?.tenantId) return [];
  const all = db.get('notifications', []);
  return all.filter((n) => {
    if (n.tenantId !== session.tenantId) return false;
    if (n.userId && n.userId !== session.userId) return false;
    if (returnId && n.returnId !== returnId) return false;
    if (type && n.type !== type) return false;
    if (unreadOnly && n.read) return false;
    return true;
  });
}

export function getUnreadCount() {
  return list({ unreadOnly: true }).length;
}

export function markRead(id) {
  return db.update('notifications', id, { read: true });
}

export function markAllRead() {
  const session = getSession();
  if (!session?.tenantId) return;
  const all = db.get('notifications', []);
  const next = all.map((n) =>
    n.tenantId === session.tenantId && (!n.userId || n.userId === session.userId)
      ? { ...n, read: true }
      : n
  );
  db.set('notifications', next);
}

/**
 * Reminder job: creates deduped notifications for verification <= 5 days,
 * due dates <= 7 days, and approved returns unfiled >= 3 days.
 */
export function runReminderJob(nowDate = new Date()) {
  const session = getSession();
  if (!session?.tenantId || session.portal !== 'filer') return [];

  const created = [];
  const returns = db.get('returns', []).filter((r) => r.tenantId === session.tenantId);

  // 1. Verification <= 5 days left
  for (const r of returns) {
    if (r.status === 'Filed' && r.filedAt) {
      const deadlineMs = new Date(r.filedAt).getTime() + 30 * 24 * 60 * 60 * 1000;
      const daysLeft = Math.ceil((deadlineMs - nowDate.getTime()) / (24 * 60 * 60 * 1000));
      if (daysLeft <= 5) {
        const res = add({
          type: 'warning',
          eventKey: 'verification_pending',
          dedupeKey: `verify_due_${r.id}`,
          title: 'E-Verification Urgent',
          message: `Return ${r.itrForm} (${r.ay}) has ${Math.max(0, daysLeft)} days left to e-verify.`,
          returnId: r.id,
        });
        if (res) created.push(res);
      }
    }

    // 2. Approved returns not filed for 3+ days
    if (r.status === 'Approved') {
      const approvedEntry = [...(r.statusHistory || [])].reverse().find((h) => h.status === 'Approved');
      const refTime = approvedEntry?.at || r.updatedAt;
      if (refTime) {
        const daysSince = Math.floor((nowDate.getTime() - new Date(refTime).getTime()) / (24 * 60 * 60 * 1000));
        if (daysSince >= 3) {
          const res = add({
            type: 'info',
            eventKey: 'approved_unfiled',
            dedupeKey: `approved_unfiled_${r.id}`,
            title: 'Approved Return Ready to File',
            message: `${r.itrForm} (${r.ay}) has been Approved for ${daysSince} days and is awaiting ERI filing.`,
            returnId: r.id,
          });
          if (res) created.push(res);
        }
      }
    }
  }

  // 3. Statutory due dates within 7 days
  const dueSoon = getUpcomingDueDates(7, nowDate);
  for (const d of dueSoon) {
    const res = add({
      type: 'warning',
      eventKey: 'due_date_reminder',
      dedupeKey: `due_${d.id}`,
      title: `Due in ${d.daysLeft} day${d.daysLeft === 1 ? '' : 's'}: ${d.title}`,
      message: `${d.ay} statutory deadline is ${d.date}.`,
      link: '/filer/dashboard',
    });
    if (res) created.push(res);
  }

  // 4. Notices due <= 7 days or overdue
  const startToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const notices = db.get('notices', []).filter((n) => n.tenantId === session.tenantId && n.status !== 'Closed' && n.status !== 'Response filed');
  for (const n of notices) {
    if (!n.dueDate) continue;
    const daysLeft = Math.ceil((new Date(`${n.dueDate}T00:00:00`).getTime() - startToday) / (24 * 60 * 60 * 1000));
    if (daysLeft < 0) {
      const res = add({
        type: 'danger',
        eventKey: 'notice_overdue',
        dedupeKey: `notice_overdue_${n.id}`,
        title: `Overdue Notice: ${n.section}`,
        message: `DIN ${n.din} was due on ${n.dueDate}.`,
        link: `/filer/notices/${n.id}`,
      });
      if (res) created.push(res);
    } else if (daysLeft <= 7) {
      const res = add({
        type: 'warning',
        eventKey: 'notice_overdue',
        dedupeKey: `notice_due7_${n.id}`,
        title: `Notice Due in ${daysLeft}d: ${n.section}`,
        message: `DIN ${n.din} due on ${n.dueDate}.`,
        link: `/filer/notices/${n.id}`,
      });
      if (res) created.push(res);
    }
  }

  // 5. Overdue tasks
  const todayStr = nowDate.toISOString().slice(0, 10);
  const tasks = db.get('tasks', []).filter((t) => t.tenantId === session.tenantId && t.status !== 'Done');
  for (const t of tasks) {
    if (t.dueDate && t.dueDate < todayStr) {
      const res = add({
        type: 'warning',
        eventKey: 'task_overdue',
        dedupeKey: `task_overdue_${t.id}`,
        title: `Overdue Task: ${t.title}`,
        message: `Due on ${t.dueDate}`,
        userId: t.assignedTo,
        link: '/filer/tasks',
      });
      if (res) created.push(res);
    }
  }

  return created;
}
