import { hasPermission, ROLES } from '../constants/permissions';
import { compareRegimes } from '../taxEngine/compute';
import { emptyReturn } from '../taxEngine/returnModel';
import { getEnabledAssessmentYears, getEnabledItrForms } from './admin/taxConfigService';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import * as db from './db';

export const RETURN_TYPES = ['Original', 'Revised', 'Belated', 'Updated ITR-U'];
export const ITR_FORMS = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4', 'ITR-5', 'ITR-6', 'ITR-7'];
export const READ_ONLY_STATUSES = ['Approved', 'Filed', 'Verified', 'Processed'];
export const LOCK_EXPIRY_MS = 10 * 60 * 1000;

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) {
    throw new Error('Authentication required.');
  }
  return session;
}

function getCurrentTenant(tenantId) {
  return db.get('tenants', []).find((t) => t.id === tenantId) || null;
}

/**
 * Suggests an ITR form based on taxpayer entity status and 8-question checklist.
 */
export function suggestItrForm(taxpayerStatus, answers = {}) {
  if (taxpayerStatus === 'Firm' || taxpayerStatus === 'LLP' || taxpayerStatus === 'AOP/BOI') {
    return {
      itrForm: 'ITR-5',
      reason: `ITR-5 is applicable for ${taxpayerStatus} entities (basic demo support).`,
    };
  }
  if (taxpayerStatus === 'Company') {
    return {
      itrForm: 'ITR-6',
      reason: 'ITR-6 is applicable for Companies (basic demo support).',
    };
  }
  if (taxpayerStatus === 'Trust') {
    return {
      itrForm: 'ITR-7',
      reason: 'ITR-7 is applicable for Charitable/Religious Trusts (basic demo support).',
    };
  }

  // Individual / HUF
  if (answers.hasBusinessIncome) {
    if (
      answers.presumptiveOnly &&
      !answers.hasCapitalGains &&
      !answers.hasMoreThanOneHP &&
      !answers.hasForeignAssets &&
      !answers.isDirectorOrUnlisted &&
      !answers.incomeAbove50L &&
      !answers.agriAbove5000
    ) {
      return {
        itrForm: 'ITR-4',
        reason: 'ITR-4 (Sugam) because you have presumptive business/profession income only.',
      };
    }
    return {
      itrForm: 'ITR-3',
      reason: 'ITR-3 because you have non-presumptive business/profession income or additional schedules.',
    };
  }

  if (answers.hasCapitalGains) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because you have capital gains.' };
  }
  if (answers.hasMoreThanOneHP) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because you own more than one house property.' };
  }
  if (answers.hasForeignAssets) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because you hold foreign assets or foreign income.' };
  }
  if (answers.isDirectorOrUnlisted) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because you are a company director or hold unlisted shares.' };
  }
  if (answers.incomeAbove50L) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because total income exceeds ₹50 lakh.' };
  }
  if (answers.agriAbove5000) {
    return { itrForm: 'ITR-2', reason: 'ITR-2 because agricultural income exceeds ₹5,000.' };
  }

  return {
    itrForm: 'ITR-1',
    reason: 'ITR-1 (Sahaj) because you have salary/one house property/other sources up to ₹50L.',
  };
}

export function isReturnReadOnly(ret) {
  return Boolean(ret && READ_ONLY_STATUSES.includes(ret.status));
}

export function isLockActive(ret, currentUserId = null) {
  if (!ret?.lockedBy || !ret?.lockedAt) return false;
  const elapsed = Date.now() - new Date(ret.lockedAt).getTime();
  if (elapsed >= LOCK_EXPIRY_MS) return false;
  return currentUserId ? ret.lockedBy !== currentUserId : true;
}

export function getReturns(filters = {}) {
  const session = requireSession();
  const returns = db
    .get('returns', [])
    .filter((r) => r.tenantId === session.tenantId);

  return returns.filter((r) => {
    if (filters.ay && r.ay !== filters.ay) return false;
    if (filters.status && r.status !== filters.status) return false;
    if (filters.itrForm && r.itrForm !== filters.itrForm) return false;
    if (filters.preparedBy && r.preparedBy !== filters.preparedBy) return false;
    if (filters.clientId && r.clientId !== filters.clientId) return false;
    return true;
  });
}

export function getReturnById(id) {
  const session = requireSession();
  const ret = db
    .get('returns', [])
    .find((r) => r.id === id && r.tenantId === session.tenantId);
  return ret || null;
}

export function createReturn({ clientId, ay, returnType = 'Original', itrForm, regime = 'auto' }) {
  assertWritable();
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'returns.prepare', tenant?.settings)) {
    throw new Error('You do not have permission to prepare returns.');
  }
  if (!getEnabledAssessmentYears().includes(ay)) {
    throw new Error(`${ay} is currently disabled for new filings by Platform Admin.`);
  }
  if (itrForm && !getEnabledItrForms().includes(itrForm)) {
    throw new Error(`${itrForm} is currently disabled for new filings by Platform Admin.`);
  }

  const clients = db.get('clients', []);
  const client = clients.find((c) => c.id === clientId && c.tenantId === session.tenantId);
  if (!client) {
    throw new Error('Client not found in your firm.');
  }

  const existing = db
    .get('returns', [])
    .find(
      (r) =>
        r.tenantId === session.tenantId &&
        r.clientId === clientId &&
        r.ay === ay &&
        r.returnType === returnType
    );
  if (existing) {
    throw new Error(
      `A ${returnType} return for ${client.name} (${ay}) already exists.`
    );
  }

  const now = new Date().toISOString();
  const baseData = emptyReturn(ay);
  baseData.taxpayer = {
    status: client.status || 'Individual',
    age: 35,
    residentialStatus: client.residentialStatus || 'Resident',
  };

  const newReturn = {
    id: db.generateId('ret'),
    tenantId: session.tenantId,
    clientId,
    ay,
    itrForm: itrForm || 'ITR-1',
    returnType,
    regime,
    data: baseData,
    status: 'Draft',
    preparedBy: session.userId,
    reviewedBy: null,
    approvedBy: null,
    comments: [],
    statusHistory: [
      { status: 'Draft', by: session.name, at: now, note: `Started ${itrForm} (${returnType})` },
    ],
    lockedBy: session.userId,
    lockedByName: session.name,
    lockedByRole: session.role,
    lockedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const all = db.get('returns', []);
  db.set('returns', [newReturn, ...all]);
  auditService.log('return_create', `Started ${itrForm} (${ay}) for ${client.pan}`);
  return newReturn;
}

export function saveReturnData(id, { data, regime }) {
  assertWritable();
  const session = requireSession();
  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');

  if (isReturnReadOnly(ret)) {
    throw new Error(`Return is ${ret.status} and cannot be edited.`);
  }
  if (isLockActive(ret, session.userId)) {
    throw new Error(`Return is currently locked by ${ret.lockedByName || 'another user'}.`);
  }

  const now = new Date().toISOString();
  return db.update('returns', id, {
    data: data ?? ret.data,
    regime: regime ?? ret.regime,
    lockedBy: session.userId,
    lockedByName: session.name,
    lockedByRole: session.role,
    lockedAt: now,
    updatedAt: now,
  });
}

export function acquireLock(id) {
  const session = requireSession();
  const ret = getReturnById(id);
  if (!ret || isReturnReadOnly(ret)) return ret;

  if (isLockActive(ret, session.userId)) {
    return ret;
  }

  const now = new Date().toISOString();
  return db.update('returns', id, {
    lockedBy: session.userId,
    lockedByName: session.name,
    lockedByRole: session.role,
    lockedAt: now,
  });
}

export function releaseLock(id) {
  const session = requireSession();
  const ret = getReturnById(id);
  if (!ret || ret.lockedBy !== session.userId) return;
  db.update('returns', id, {
    lockedBy: null,
    lockedByName: null,
    lockedByRole: null,
    lockedAt: null,
  });
}

export function takeOverLock(id) {
  const session = requireSession();
  if (session.role !== ROLES.OWNER) {
    throw new Error('Only Firm Owners can take over a locked return.');
  }
  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');

  const now = new Date().toISOString();
  const updated = db.update('returns', id, {
    lockedBy: session.userId,
    lockedByName: session.name,
    lockedByRole: session.role,
    lockedAt: now,
  });
  auditService.log('return_lock_takeover', `Owner took over lock on return ${id}`);
  return updated;
}

export function submitForReview(id) {
  const session = requireSession();
  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');
  if (ret.status !== 'Draft') {
    throw new Error('Only Draft returns can be submitted for review.');
  }

  const now = new Date().toISOString();
  const updated = db.update('returns', id, {
    status: 'In Review',
    lockedBy: null,
    lockedByName: null,
    lockedByRole: null,
    lockedAt: null,
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: 'In Review', by: session.name, at: now, note: 'Submitted for review' },
    ],
  });
  auditService.log('return_submit_review', `Submitted return ${id} (${ret.itrForm}) for review`);
  return updated;
}

export function approveReturn(id) {
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'returns.approve', tenant?.settings)) {
    throw new Error('Only Reviewers and Owners can approve returns.');
  }

  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');
  if (ret.status !== 'In Review') {
    throw new Error('Only In Review returns can be approved.');
  }

  const now = new Date().toISOString();
  const updated = db.update('returns', id, {
    status: 'Approved',
    reviewedBy: session.userId,
    approvedBy: session.userId,
    lockedBy: null,
    lockedByName: null,
    lockedByRole: null,
    lockedAt: null,
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: 'Approved', by: session.name, at: now, note: 'Approved for filing' },
    ],
  });
  auditService.log('return_approve', `Approved return ${id} (${ret.itrForm})`);
  return updated;
}

export function sendBackToDraft(id, comment) {
  const session = requireSession();
  const tenant = getCurrentTenant(session.tenantId);
  if (!hasPermission(session, 'returns.approve', tenant?.settings)) {
    throw new Error('Only Reviewers and Owners can send returns back.');
  }
  if (!comment?.trim()) {
    throw new Error('A review comment is required when sending a return back to Draft.');
  }

  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');
  if (ret.status !== 'In Review') {
    throw new Error('Only In Review returns can be sent back to Draft.');
  }

  const now = new Date().toISOString();
  const commentEntry = {
    id: db.generateId('cmt'),
    author: session.name,
    role: session.role,
    text: comment.trim(),
    createdAt: now,
  };

  const updated = db.update('returns', id, {
    status: 'Draft',
    reviewedBy: session.userId,
    comments: [...(ret.comments || []), commentEntry],
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: 'Draft', by: session.name, at: now, note: `Sent back: ${comment.trim()}` },
    ],
  });
  auditService.log('return_send_back', `Sent return ${id} back to Draft: ${comment.trim()}`);
  return updated;
}

export function reopenReturn(id, comment) {
  const session = requireSession();
  if (session.role !== ROLES.OWNER) {
    throw new Error('Only Firm Owners can reopen an Approved return.');
  }
  if (!comment?.trim()) {
    throw new Error('A reason comment is required to reopen an approved return.');
  }

  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');
  if (ret.status !== 'Approved') {
    throw new Error('Only Approved returns can be reopened.');
  }

  const now = new Date().toISOString();
  const commentEntry = {
    id: db.generateId('cmt'),
    author: session.name,
    role: session.role,
    text: `[Reopened] ${comment.trim()}`,
    createdAt: now,
  };

  const updated = db.update('returns', id, {
    status: 'Draft',
    approvedBy: null,
    comments: [...(ret.comments || []), commentEntry],
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: 'Draft', by: session.name, at: now, note: `Reopened: ${comment.trim()}` },
    ],
  });
  auditService.log('return_reopen', `Reopened return ${id}: ${comment.trim()}`);
  return updated;
}

export function addComment(id, text) {
  const session = requireSession();
  if (!text?.trim()) throw new Error('Comment cannot be empty.');
  const ret = getReturnById(id);
  if (!ret) throw new Error('Return not found.');

  const now = new Date().toISOString();
  const entry = {
    id: db.generateId('cmt'),
    author: session.name,
    role: session.role,
    text: text.trim(),
    createdAt: now,
  };
  return db.update('returns', id, {
    comments: [...(ret.comments || []), entry],
  });
}

export function computeReturnTaxSummary(ret) {
  if (!ret?.data) return null;
  const cmp = compareRegimes(ret.data);
  const chosen = ret.regime === 'old' ? cmp.old : ret.regime === 'new' ? cmp.new : cmp[cmp.recommended];
  return {
    comparison: cmp,
    activeRegime: ret.regime === 'auto' ? cmp.recommended : ret.regime,
    netPayableOrRefund: chosen.netPayableOrRefund,
  };
}
