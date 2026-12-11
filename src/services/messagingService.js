import * as auditService from './auditService';
import { getSession } from './authService';
import * as db from './db';
import { getPreferences } from './notificationService';

export const MESSAGE_TEMPLATES = [
  {
    id: 'otp',
    name: 'OTP Verification',
    subject: 'Your Finxora Verification OTP',
    body: 'Hello {{clientName}}, your OTP for {{firmName}} verification is {{otp}}. Do not share it with anyone.',
  },
  {
    id: 'password_reset',
    name: 'Password Reset',
    subject: 'Reset your Finxora password',
    body: 'Hello {{clientName}}, use OTP {{otp}} to reset your {{firmName}} account password.',
  },
  {
    id: 'return_filed',
    name: 'Return Filed',
    subject: 'ITR Filed for {{ay}} – Ack {{ackNo}}',
    body: 'Dear {{clientName}}, your Income Tax Return for {{ay}} has been filed by {{firmName}}. Acknowledgement No: {{ackNo}}. Please complete e-verification within 30 days.',
  },
  {
    id: 'verification_pending',
    name: 'Verification Pending',
    subject: 'Action Required: E-Verify ITR for {{ay}}',
    body: 'Reminder from {{firmName}}: Dear {{clientName}}, your {{ay}} return (Ack: {{ackNo}}) is pending e-verification.',
  },
  {
    id: 'refund_issued',
    name: 'Refund Issued',
    subject: 'Income Tax Refund Issued – {{amount}}',
    body: 'Good news {{clientName}}! CPC has issued your {{ay}} refund of {{amount}} (Ack: {{ackNo}}). – {{firmName}}',
  },
  {
    id: 'demand_raised',
    name: 'Demand Raised',
    subject: 'Notice u/s 143(1): Demand of {{amount}}',
    body: 'Dear {{clientName}}, CPC raised a demand of {{amount}} for {{ay}} (Ack: {{ackNo}}). Please contact {{firmName}} for review.',
  },
  {
    id: 'subscription_expiry',
    name: 'Subscription Expiry',
    subject: 'Your Finxora subscription is expiring',
    body: 'Hello {{clientName}}, your {{firmName}} Finxora plan expires soon. Renew to avoid read-only mode.',
  },
  {
    id: 'payment_receipt',
    name: 'Payment Receipt',
    subject: 'Payment Receipt – {{amount}}',
    body: 'Thank you {{clientName}}! We received {{amount}} for your {{firmName}} subscription.',
  },
  {
    id: 'lead_intro',
    name: 'CRM Lead Introduction',
    subject: 'Finxora ITR Filing Platform for {{firmName}}',
    body: 'Hello {{leadName}}, thank you for connecting with Finxora for {{firmName}}. Let me know a good time to walk you through our CA workflow. – {{agentName}}',
  },
  {
    id: 'lead_demo_invite',
    name: 'CRM Demo Invitation',
    subject: 'Finxora Demo Scheduled for {{firmName}} ({{demoTime}})',
    body: 'Hi {{leadName}}, your Finxora product demo for {{firmName}} is scheduled for {{demoTime}}. Looking forward to speaking with you! – {{agentName}}',
  },
  {
    id: 'lead_follow_up',
    name: 'CRM Lead Follow-Up',
    subject: 'Following up on Finxora for {{firmName}}',
    body: 'Hi {{leadName}}, checking in regarding our Finxora proposal for {{firmName}}. Happy to answer any questions. – {{agentName}}',
  },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTemplate(templateText, variables = {}) {
  return String(templateText || '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return key in variables ? escapeHtml(variables[key]) : '';
  });
}

function maskRecipient(channel, value) {
  const s = String(value || '');
  if (!s) return '—';
  if (channel === 'Email') {
    const [u, d] = s.split('@');
    if (!d) return s;
    return `${u.slice(0, 2)}***@${d}`;
  }
  return s.length >= 6 ? `XXXXXX${s.slice(-4)}` : s;
}

function resolveLatestTemplates() {
  const stored = db.get('admin_templates', null);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored.map((t) => {
      const active =
        t.versions?.find((v) => v.version === t.currentVersion) || t.versions?.[0] || t;
      return {
        id: t.id,
        name: t.name,
        channel: active.channel || t.channel || 'Both',
        subject: active.subject,
        body: active.body,
      };
    });
  }
  return MESSAGE_TEMPLATES;
}

export function getTemplates() {
  return resolveLatestTemplates();
}

export function sendMessage({
  channel = 'Email',
  recipient = '',
  templateId = 'return_filed',
  eventKey = null,
  variables = {},
  attachments = [],
  skipPreferenceCheck = false,
  customBody = null,
}) {
  const session = getSession();
  if (!session || (!session.tenantId && session.portal !== 'admin')) {
    throw new Error('Authentication required.');
  }

  if (!skipPreferenceCheck && eventKey) {
    const prefs = getPreferences();
    const prefKey = channel === 'WhatsApp' ? 'whatsapp' : 'email';
    if (prefs[eventKey] && !prefs[eventKey][prefKey]) {
      return null;
    }
  }

  const allTemplates = resolveLatestTemplates();
  const tpl = allTemplates.find((t) => t.id === templateId) || allTemplates[2] || MESSAGE_TEMPLATES[2];
  const renderedBody = customBody !== null ? escapeHtml(customBody) : renderTemplate(tpl.body, variables);
  const renderedSubject = renderTemplate(tpl.subject, variables);

  // Mock delivery status flow: Queued -> Sent -> Delivered (or Read for WhatsApp), 5% Failed
  const failed = Math.random() < 0.05;
  const finalStatus = failed ? 'Failed' : channel === 'WhatsApp' ? 'Read' : 'Delivered';

  const entry = {
    id: db.generateId('msg'),
    tenantId: session.tenantId,
    userId: session.userId,
    channel,
    recipientMasked: maskRecipient(channel, recipient),
    templateId: tpl.id,
    templateName: tpl.name,
    subject: renderedSubject,
    body: renderedBody,
    attachments,
    status: finalStatus,
    timestamp: new Date().toISOString(),
  };

  const all = db.get('messages', []);
  db.set('messages', [entry, ...all]);
  auditService.log('client_message_sent', `Sent ${channel} (${tpl.name}) to ${entry.recipientMasked}`);
  return entry;
}

export function getMessages() {
  const session = getSession();
  if (!session?.tenantId) return [];
  return db.get('messages', []).filter((m) => m.tenantId === session.tenantId);
}
