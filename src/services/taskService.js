import { ROLES } from '../constants/permissions';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import * as db from './db';
import * as notificationService from './notificationService';

export const TASK_STATUSES = ['To do', 'In progress', 'Waiting on client', 'Done'];
export const TASK_PRIORITIES = ['Low', 'Medium', 'High'];

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  return session;
}

export function getTasks(filters = {}) {
  const session = requireSession();
  const isStaff = session.role === ROLES.STAFF;
  const all = db
    .get('tasks', [])
    .filter((t) => t.tenantId === session.tenantId)
    .filter((t) => !isStaff || t.assignedTo === session.userId);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const weekAheadStr = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return all.filter((t) => {
    if (filters.mine && t.assignedTo !== session.userId) return false;
    if (filters.assignedTo && t.assignedTo !== filters.assignedTo) return false;
    if (filters.clientId && t.clientId !== filters.clientId) return false;
    if (filters.status && t.status !== filters.status) return false;
    if (filters.overdue && (t.status === 'Done' || !t.dueDate || t.dueDate >= todayStr)) return false;
    if (filters.dueThisWeek && (t.status === 'Done' || !t.dueDate || t.dueDate < todayStr || t.dueDate > weekAheadStr)) {
      return false;
    }
    return true;
  });
}

export function createTask({
  title,
  description = '',
  clientId = null,
  returnId = null,
  noticeId = null,
  assignedTo = null,
  dueDate = '',
  priority = 'Medium',
}) {
  assertWritable();
  const session = requireSession();
  if (!title?.trim()) throw new Error('Task title is required.');

  const now = new Date().toISOString();
  const task = {
    id: db.generateId('tsk'),
    tenantId: session.tenantId,
    title: title.trim(),
    description: description.trim(),
    clientId,
    returnId,
    noticeId,
    assignedTo: assignedTo || session.userId,
    dueDate: dueDate || new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    priority,
    status: 'To do',
    comments: [],
    createdBy: session.userId,
    createdByName: session.name,
    createdAt: now,
    updatedAt: now,
  };

  const all = db.get('tasks', []);
  db.set('tasks', [task, ...all]);
  auditService.log('task_create', `Created task "${task.title}"`);

  if (task.assignedTo) {
    notificationService.add({
      type: 'info',
      eventKey: 'task_assigned',
      dedupeKey: `task_assigned_${task.id}`,
      title: 'New Task Assigned',
      message: `${task.title} (Due: ${task.dueDate})`,
      userId: task.assignedTo,
      link: '/filer/tasks',
    });
  }

  return task;
}

export function updateTaskStatus(id, status) {
  const session = requireSession();
  if (!TASK_STATUSES.includes(status)) throw new Error('Invalid task status.');
  const task = db.get('tasks', []).find((t) => t.id === id && t.tenantId === session.tenantId);
  if (!task) throw new Error('Task not found.');
  if (session.role === ROLES.STAFF && task.assignedTo !== session.userId) {
    throw new Error('Staff can only update tasks assigned to them.');
  }

  const updated = db.update('tasks', id, { status });
  auditService.log('task_status_change', `Moved task "${task.title}" to ${status}`);
  return updated;
}

export function addTaskComment(id, text) {
  const session = requireSession();
  if (!text?.trim()) throw new Error('Comment cannot be empty.');
  const task = db.get('tasks', []).find((t) => t.id === id && t.tenantId === session.tenantId);
  if (!task) throw new Error('Task not found.');

  const entry = {
    id: db.generateId('tcmt'),
    author: session.name,
    text: text.trim(),
    at: new Date().toISOString(),
  };
  return db.update('tasks', id, { comments: [...(task.comments || []), entry] });
}
