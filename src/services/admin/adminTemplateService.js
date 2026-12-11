import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';
import { MESSAGE_TEMPLATES } from '../messagingService';
import { hasAdminPermission } from './staffRoleService';

export const TEMPLATE_VARIABLES = ['clientName', 'ackNo', 'ay', 'amount', 'firmName', 'otp'];

export const SAMPLE_TEMPLATE_VARS = {
  clientName: 'Rajesh Agarwal',
  ackNo: '482910482910482',
  ay: 'AY 2026-27',
  amount: '₹42,500',
  firmName: 'Sharma & Associates',
  otp: '482913',
};

function requireTemplatePerm(action = 'View') {
  const session = getSession();
  if (!hasAdminPermission(session, 'Templates & Announcements', action)) {
    throw new Error(`Access denied: missing Templates & Announcements (${action}) permission.`);
  }
  return session;
}

function ensureTemplatesSeeded() {
  const existing = db.get('admin_templates', null);
  if (Array.isArray(existing) && existing.length > 0) return existing;

  const now = new Date().toISOString();
  const seeded = MESSAGE_TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    channel: 'Both',
    currentVersion: 1,
    versions: [
      {
        version: 1,
        channel: 'Both',
        subject: t.subject,
        body: t.body,
        editedBy: 'System Seed',
        editedAt: now,
        note: 'Initial default template',
      },
    ],
  }));
  db.set('admin_templates', seeded);
  return seeded;
}

export function getTemplates() {
  return ensureTemplatesSeeded();
}

export function getActiveTemplate(templateId) {
  const list = ensureTemplatesSeeded();
  const tpl = list.find((t) => t.id === templateId);
  if (!tpl) return null;
  const active =
    tpl.versions.find((v) => v.version === tpl.currentVersion) || tpl.versions[0];
  return {
    id: tpl.id,
    name: tpl.name,
    channel: active.channel || tpl.channel || 'Both',
    subject: active.subject,
    body: active.body,
    currentVersion: tpl.currentVersion,
    versions: tpl.versions,
  };
}

export function findUnknownVariables(text = '') {
  const matches = [...String(text).matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)];
  const unknown = new Set();
  for (const m of matches) {
    if (!TEMPLATE_VARIABLES.includes(m[1])) {
      unknown.add(m[1]);
    }
  }
  return Array.from(unknown);
}

export function previewTemplate({ subject = '', body = '', vars = SAMPLE_TEMPLATE_VARS }) {
  const unknown = Array.from(
    new Set([...findUnknownVariables(subject), ...findUnknownVariables(body)])
  );
  const render = (str) =>
    String(str).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (full, key) =>
      key in vars ? String(vars[key]) : full
    );
  return {
    subject: render(subject),
    body: render(body),
    unknownVariables: unknown,
  };
}

export function updateTemplate(templateId, { channel = 'Both', subject, body, note = '' }) {
  const session = requireTemplatePerm('Edit');
  const list = ensureTemplatesSeeded();
  const idx = list.findIndex((t) => t.id === templateId);
  if (idx === -1) throw new Error('Template not found.');

  const tpl = list[idx];
  const prev = tpl.versions.find((v) => v.version === tpl.currentVersion) || tpl.versions[0];
  const nextVersion = Math.max(...tpl.versions.map((v) => v.version), 0) + 1;

  const entry = {
    version: nextVersion,
    channel,
    subject: String(subject || '').trim(),
    body: String(body || '').trim(),
    editedBy: session.name,
    editedAt: new Date().toISOString(),
    note: note.trim() || `Updated to v${nextVersion}`,
  };

  const updated = {
    ...tpl,
    channel,
    currentVersion: nextVersion,
    versions: [entry, ...tpl.versions],
  };

  const nextList = [...list];
  nextList[idx] = updated;
  db.set('admin_templates', nextList);

  auditService.log('admin_template_update', `Updated template ${tpl.name} to v${nextVersion}`, null, {
    entity: `Template (${tpl.id})`,
    beforeAfter: `v${prev.version} → v${nextVersion}`,
  });

  return getActiveTemplate(templateId);
}

export function restoreTemplateVersion(templateId, versionNumber) {
  const session = requireTemplatePerm('Edit');
  const list = ensureTemplatesSeeded();
  const idx = list.findIndex((t) => t.id === templateId);
  if (idx === -1) throw new Error('Template not found.');

  const tpl = list[idx];
  const target = tpl.versions.find((v) => v.version === Number(versionNumber));
  if (!target) throw new Error(`Version v${versionNumber} not found.`);

  const prevVersion = tpl.currentVersion;
  const nextList = [...list];
  nextList[idx] = {
    ...tpl,
    channel: target.channel || tpl.channel,
    currentVersion: target.version,
  };
  db.set('admin_templates', nextList);

  auditService.log(
    'admin_template_restore',
    `Restored template ${tpl.name} by ${session.name} to v${target.version}`,
    null,
    {
      entity: `Template (${tpl.id})`,
      beforeAfter: `v${prevVersion} → v${target.version}`,
    }
  );

  return getActiveTemplate(templateId);
}

// --- Announcements ---

export function getAnnouncements() {
  return db.get('admin_announcements', []);
}

export function createAnnouncement({
  title,
  message,
  severity = 'info',
  audienceType = 'all',
  audiencePlans = [],
  audienceTenantIds = [],
  startDate,
  endDate,
  dismissible = true,
}) {
  const session = requireTemplatePerm('Create');
  if (!title?.trim() || !message?.trim()) {
    throw new Error('Announcement title and message are required.');
  }

  const today = new Date().toISOString().slice(0, 10);
  const item = {
    id: db.generateId('ann'),
    title: title.trim(),
    message: message.trim(),
    severity,
    audienceType,
    audiencePlans,
    audienceTenantIds,
    startDate: startDate || today,
    endDate: endDate || '2099-12-31',
    dismissible: Boolean(dismissible),
    createdBy: session.name,
    createdAt: new Date().toISOString(),
  };

  db.set('admin_announcements', [item, ...getAnnouncements()]);
  auditService.log('admin_announcement_create', `Published announcement "${item.title}"`, null, {
    entity: `Announcement (${item.id})`,
    beforeAfter: `Audience: ${audienceType}`,
  });
  return item;
}

export function deleteAnnouncement(id) {
  requireTemplatePerm('Delete');
  const existing = getAnnouncements().find((a) => a.id === id);
  db.set(
    'admin_announcements',
    getAnnouncements().filter((a) => a.id !== id)
  );
  if (existing) {
    auditService.log('admin_announcement_delete', `Deleted announcement "${existing.title}"`, null, {
      entity: `Announcement (${id})`,
    });
  }
}

export function getActiveAnnouncementsForFiler(tenant, userId, nowDate = new Date()) {
  if (!tenant) return [];
  const today = nowDate.toISOString().slice(0, 10);
  const dismissals = db.get('announcement_dismissals', {});
  const userDismissed = dismissals[userId] || [];

  return getAnnouncements().filter((a) => {
    if (today < a.startDate || today > a.endDate) return false;
    if (a.dismissible && userDismissed.includes(a.id)) return false;

    if (a.audienceType === 'plan') {
      return (a.audiencePlans || []).includes(tenant.plan);
    }
    if (a.audienceType === 'tenants') {
      return (a.audienceTenantIds || []).includes(tenant.id);
    }
    return true;
  });
}

export function dismissAnnouncement(announcementId, userId) {
  if (!userId) return;
  const dismissals = db.get('announcement_dismissals', {});
  const prev = dismissals[userId] || [];
  if (!prev.includes(announcementId)) {
    db.set('announcement_dismissals', {
      ...dismissals,
      [userId]: [...prev, announcementId],
    });
  }
}
