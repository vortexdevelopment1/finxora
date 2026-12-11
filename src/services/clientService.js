import { hasPermission } from '../constants/permissions';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import { decryptSecret, encryptSecret, maskSecret } from './crypto';
import * as db from './db';
import { getPlanLimits } from './plans';

export const CLIENT_STATUSES = [
  'Individual',
  'HUF',
  'Firm',
  'LLP',
  'Company',
  'Trust',
  'AOP/BOI',
];

export const RESIDENTIAL_STATUSES = ['Resident', 'RNOR', 'Non-resident'];

export const PAN_STATUS_CHAR_MAP = {
  Individual: ['P'],
  HUF: ['H'],
  Firm: ['F'],
  LLP: ['F'],
  Company: ['C'],
  Trust: ['T'],
  'AOP/BOI': ['A', 'B'],
};

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const MOBILE_REGEX = /^\d{10}$/;
const PIN_REGEX = /^\d{6}$/;

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) {
    throw new Error('Authentication required.');
  }
  return session;
}

function getCurrentTenant(tenantId) {
  const tenants = db.get('tenants', []);
  return tenants.find((t) => t.id === tenantId) || null;
}

export function validatePanForStatus(pan, status) {
  const cleanPan = String(pan || '').trim().toUpperCase();
  if (!PAN_REGEX.test(cleanPan)) {
    return 'PAN must follow format AAAAA9999A (5 letters, 4 digits, 1 letter).';
  }
  const allowedChars = PAN_STATUS_CHAR_MAP[status];
  if (allowedChars && !allowedChars.includes(cleanPan[3])) {
    return `4th character of PAN (${cleanPan[3]}) does not match status "${status}" (expected ${allowedChars.join(' or ')}).`;
  }
  return '';
}

export function validateClientData(data, { tenantId, existingId = null } = {}) {
  const errors = {};
  const cleanPan = String(data.pan || '').trim().toUpperCase();

  if (!data.name?.trim()) {
    errors.name = 'Client name is required.';
  }

  const panErr = validatePanForStatus(cleanPan, data.status);
  if (panErr) {
    errors.pan = panErr;
  } else if (tenantId) {
    const clients = db.get('clients', []);
    const duplicate = clients.find(
      (c) => c.tenantId === tenantId && c.pan === cleanPan && c.id !== existingId
    );
    if (duplicate) {
      errors.pan = `PAN ${cleanPan} already exists in your firm (${duplicate.name}).`;
    }
  }

  if (data.mobile && !MOBILE_REGEX.test(String(data.mobile).trim())) {
    errors.mobile = 'Mobile number must be 10 digits.';
  }

  if (data.address?.pin && !PIN_REGEX.test(String(data.address.pin).trim())) {
    errors.pin = 'PIN code must be 6 digits.';
  }

  if (Array.isArray(data.bankAccounts)) {
    data.bankAccounts.forEach((b, idx) => {
      if (b.IFSC && !IFSC_REGEX.test(String(b.IFSC).trim().toUpperCase())) {
        errors[`bank_${idx}_ifsc`] = `Bank #${idx + 1}: Invalid IFSC (e.g. HDFC0000240).`;
      }
    });
  }

  return errors;
}

function sanitizeClient(client) {
  const { portalPasswordEnc, ...rest } = client;
  return {
    ...rest,
    hasPortalPassword: Boolean(portalPasswordEnc),
    portalPasswordMasked: maskSecret(portalPasswordEnc),
  };
}

export function getClientUsage() {
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  const clients = db.get('clients', []).filter((c) => c.tenantId === session.tenantId);
  const limit = getPlanLimits(tenant?.plan, tenant).clientLimit;
  return {
    count: clients.length,
    limit,
    plan: tenant?.plan || 'Trial',
    isFull: clients.length >= limit,
  };
}

export function getClients() {
  const session = requireSession();
  const clients = db.get('clients', []);
  return clients
    .filter((c) => c.tenantId === session.tenantId)
    .map(sanitizeClient);
}

export function getClientById(id) {
  const session = requireSession();
  const clients = db.get('clients', []);
  const client = clients.find((c) => c.id === id && c.tenantId === session.tenantId);
  if (!client) return null;
  return sanitizeClient(client);
}

export function searchClients(query) {
  const session = requireSession();
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const clients = db.get('clients', []);
  return clients
    .filter(
      (c) =>
        c.tenantId === session.tenantId &&
        (c.name.toLowerCase().includes(q) || c.pan.toLowerCase().includes(q))
    )
    .slice(0, 8)
    .map(sanitizeClient);
}

export async function createClient(payload) {
  assertWritable();
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'clients.create/edit', tenant?.settings)) {
    throw new Error('You do not have permission to create clients.');
  }

  const usage = getClientUsage();
  if (usage.isFull) {
    throw new Error(
      `${usage.plan} plan client limit reached (${usage.count}/${usage.limit} clients). Upgrade your plan to add more clients.`
    );
  }

  const cleanPan = String(payload.pan || '').trim().toUpperCase();
  const errors = validateClientData({ ...payload, pan: cleanPan }, { tenantId: session.tenantId });
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const portalPasswordEnc = payload.portalPassword
    ? await encryptSecret(payload.portalPassword)
    : '';

  const now = new Date().toISOString();
  const newClient = {
    id: db.generateId('cli'),
    tenantId: session.tenantId,
    pan: cleanPan,
    name: payload.name.trim(),
    status: payload.status || 'Individual',
    dobOrIncorporation: payload.dobOrIncorporation || '',
    residentialStatus: payload.residentialStatus || 'Resident',
    mobile: String(payload.mobile || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    address: {
      line1: payload.address?.line1 || '',
      city: payload.address?.city || '',
      state: payload.address?.state || '',
      pin: String(payload.address?.pin || '').trim(),
    },
    aadhaarLinked: payload.aadhaarLinked ?? null,
    group: String(payload.group || '').trim(),
    assignedTo: payload.assignedTo || session.userId,
    notes: payload.notes || '',
    portalUserId: payload.portalUserId || cleanPan,
    portalPasswordEnc,
    eriConsent: payload.eriConsent || 'Not Requested',
    bankAccounts: (payload.bankAccounts || []).map((b) => ({
      id: b.id || db.generateId('bnk'),
      bank: b.bank?.trim() || '',
      accountNo: b.accountNo?.trim() || '',
      IFSC: String(b.IFSC || '').trim().toUpperCase(),
      type: b.type || 'Savings',
      isRefundAccount: Boolean(b.isRefundAccount),
    })),
    returnHistory: payload.returnHistory || [],
    createdAt: now,
    updatedAt: now,
  };

  const allClients = db.get('clients', []);
  db.set('clients', [newClient, ...allClients]);
  auditService.log('client_create', `Added client ${newClient.name} (${newClient.pan})`);
  return sanitizeClient(newClient);
}

export async function updateClient(id, payload) {
  assertWritable();
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'clients.create/edit', tenant?.settings)) {
    throw new Error('You do not have permission to edit clients.');
  }

  const allClients = db.get('clients', []);
  const existing = allClients.find((c) => c.id === id && c.tenantId === session.tenantId);
  if (!existing) {
    throw new Error('Client not found in your firm.');
  }

  const cleanPan = String(payload.pan || existing.pan).trim().toUpperCase();
  const errors = validateClientData(
    { ...existing, ...payload, pan: cleanPan },
    { tenantId: session.tenantId, existingId: id }
  );
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const portalPasswordEnc = payload.portalPassword
    ? await encryptSecret(payload.portalPassword)
    : existing.portalPasswordEnc;

  const updated = db.update('clients', id, {
    pan: cleanPan,
    name: payload.name !== undefined ? payload.name.trim() : existing.name,
    status: payload.status ?? existing.status,
    dobOrIncorporation: payload.dobOrIncorporation ?? existing.dobOrIncorporation,
    residentialStatus: payload.residentialStatus ?? existing.residentialStatus,
    mobile: payload.mobile !== undefined ? String(payload.mobile).trim() : existing.mobile,
    email: payload.email !== undefined ? String(payload.email).trim().toLowerCase() : existing.email,
    address: payload.address ? { ...existing.address, ...payload.address } : existing.address,
    aadhaarLinked: payload.aadhaarLinked !== undefined ? payload.aadhaarLinked : existing.aadhaarLinked,
    group: payload.group !== undefined ? String(payload.group).trim() : existing.group,
    assignedTo: payload.assignedTo !== undefined ? payload.assignedTo : existing.assignedTo,
    notes: payload.notes !== undefined ? payload.notes : existing.notes,
    portalUserId: payload.portalUserId !== undefined ? payload.portalUserId : existing.portalUserId,
    portalPasswordEnc,
    bankAccounts: payload.bankAccounts
      ? payload.bankAccounts.map((b) => ({
          id: b.id || db.generateId('bnk'),
          bank: b.bank?.trim() || '',
          accountNo: b.accountNo?.trim() || '',
          IFSC: String(b.IFSC || '').trim().toUpperCase(),
          type: b.type || 'Savings',
          isRefundAccount: Boolean(b.isRefundAccount),
        }))
      : existing.bankAccounts,
  });

  auditService.log('client_update', `Updated client ${updated.name} (${updated.pan})`);
  return sanitizeClient(updated);
}

export function deleteClient(id) {
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'clients.delete', tenant?.settings)) {
    throw new Error('Only Owners and Reviewers can delete clients.');
  }

  const allClients = db.get('clients', []);
  const target = allClients.find((c) => c.id === id && c.tenantId === session.tenantId);
  if (!target) {
    throw new Error('Client not found.');
  }

  db.remove('clients', id);
  auditService.log('client_delete', `Deleted client ${target.name} (${target.pan})`);
  return true;
}

export function bulkAssign(clientIds, memberId) {
  const session = requireSession();
  clientIds.forEach((id) => {
    const c = db.get('clients', []).find((x) => x.id === id && x.tenantId === session.tenantId);
    if (c) db.update('clients', id, { assignedTo: memberId });
  });
  auditService.log('client_bulk_assign', `Assigned ${clientIds.length} clients to member ${memberId}`);
}

export function bulkAddToGroup(clientIds, groupName) {
  const session = requireSession();
  const cleanGroup = String(groupName || '').trim();
  clientIds.forEach((id) => {
    const c = db.get('clients', []).find((x) => x.id === id && x.tenantId === session.tenantId);
    if (c) db.update('clients', id, { group: cleanGroup });
  });
  auditService.log('client_bulk_group', `Added ${clientIds.length} clients to group "${cleanGroup}"`);
}

export async function revealPortalPassword(clientId) {
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'credentials.view', tenant?.settings)) {
    throw new Error('You do not have permission to view client portal credentials.');
  }

  const client = db
    .get('clients', [])
    .find((c) => c.id === clientId && c.tenantId === session.tenantId);
  if (!client) {
    throw new Error('Client not found.');
  }

  const plain = client.portalPasswordEnc ? await decryptSecret(client.portalPasswordEnc) : '';
  auditService.log('credentials_view', `Viewed portal credentials of ${client.pan}`);
  return plain || '(Not set)';
}

export function requestEriConsent(clientId) {
  const session = requireSession();
  const client = db
    .get('clients', [])
    .find((c) => c.id === clientId && c.tenantId === session.tenantId);
  if (!client) throw new Error('Client not found.');

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  db.set('pending_eri_consent', { clientId, otp, expiresAt: Date.now() + 5 * 60 * 1000 });
  db.update('clients', clientId, { eriConsent: 'Pending' });
  return { otp, mobile: client.mobile };
}

export function verifyEriConsent(clientId, otp) {
  const session = requireSession();
  const pending = db.get('pending_eri_consent', null);
  if (!pending || pending.clientId !== clientId || pending.expiresAt < Date.now()) {
    throw new Error('Consent OTP expired. Please request again.');
  }
  if (String(otp || '').trim() !== pending.otp) {
    throw new Error('Invalid consent OTP.');
  }

  db.remove('pending_eri_consent');
  const updated = db.update('clients', clientId, { eriConsent: 'Active' });
  const client = db.get('clients', []).find((c) => c.id === clientId && c.tenantId === session.tenantId);
  if (client) {
    auditService.log('eri_consent_verified', `Taxpayer ERI consent activated for ${client.pan}`);
  }
  return sanitizeClient(updated);
}

export function validateBulkRows(rawRows) {
  const session = requireSession();
  const existingPans = new Set(
    db
      .get('clients', [])
      .filter((c) => c.tenantId === session.tenantId)
      .map((c) => c.pan)
  );
  const seenInBatch = new Set();

  const validRows = [];
  const invalidRows = [];

  rawRows.forEach((raw, idx) => {
    const name = String(raw.name || raw.Name || '').trim();
    const pan = String(raw.pan || raw.PAN || '').trim().toUpperCase();
    const status = String(raw.status || raw.Status || 'Individual').trim();
    const mobile = String(raw.mobile || raw.Mobile || '').trim();
    const email = String(raw.email || raw.Email || '').trim().toLowerCase();
    const group = String(raw.group || raw.Group || '').trim();
    const residentialStatus = String(
      raw.residentialStatus || raw['Residential Status'] || 'Resident'
    ).trim();
    const state = String(raw.state || raw.State || '').trim();
    const pin = String(raw.pin || raw.PIN || '').trim();

    let reason = '';
    if (!name) {
      reason = 'Missing client name';
    } else if (!CLIENT_STATUSES.includes(status)) {
      reason = `Invalid status "${status}"`;
    } else {
      const panErr = validatePanForStatus(pan, status);
      if (panErr) {
        reason = panErr;
      } else if (existingPans.has(pan) || seenInBatch.has(pan)) {
        reason = `Duplicate PAN (${pan})`;
      } else if (mobile && !MOBILE_REGEX.test(mobile)) {
        reason = 'Mobile must be 10 digits';
      } else if (pin && !PIN_REGEX.test(pin)) {
        reason = 'PIN must be 6 digits';
      }
    }

    const normalized = {
      rowNumber: idx + 1,
      name,
      pan,
      status,
      mobile,
      email,
      group,
      residentialStatus: RESIDENTIAL_STATUSES.includes(residentialStatus)
        ? residentialStatus
        : 'Resident',
      address: { line1: '', city: '', state, pin },
    };

    if (reason) {
      invalidRows.push({ ...normalized, reason });
    } else {
      seenInBatch.add(pan);
      validRows.push(normalized);
    }
  });

  return { validRows, invalidRows };
}

export async function importBulkClients(validRows) {
  requireSession();
  const usage = getClientUsage();
  if (usage.count + validRows.length > usage.limit) {
    throw new Error(
      `Importing ${validRows.length} clients exceeds ${usage.plan} plan limit (${usage.count}/${usage.limit}).`
    );
  }

  const created = [];
  for (const row of validRows) {
    const c = await createClient(row);
    created.push(c);
  }
  return created;
}

export function getClientAuditLogs(clientPan) {
  const session = requireSession();
  const logs = db.get('audit_logs', []);
  return logs.filter(
    (entry) =>
      entry.tenantId === session.tenantId &&
      entry.details &&
      entry.details.includes(clientPan)
  );
}
