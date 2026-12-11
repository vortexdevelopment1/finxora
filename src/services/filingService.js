import { hasPermission } from '../constants/permissions';
import * as auditService from './auditService';
import { getSession } from './authService';
import { assertWritable } from './billingService';
import * as clientService from './clientService';
import * as db from './db';
import * as eriClient from './eri/eriClient';
import { runPreFilingChecks } from './filingChecks';
import { buildItrJson } from './itrJson';
import * as noticeService from './noticeService';
import * as notificationService from './notificationService';
import * as returnService from './returnService';

const DEFAULT_BACKOFF_MS = [2000, 4000, 8000];
const MAX_ATTEMPTS = 3;

function requireSession() {
  const session = getSession();
  if (!session?.tenantId) throw new Error('Authentication required.');
  return session;
}

function getTenant(tenantId) {
  return db.get('tenants', []).find((t) => t.id === tenantId) || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fileSingleReturn(
  returnId,
  { backoffMs = DEFAULT_BACKOFF_MS, onAttempt } = {}
) {
  assertWritable();
  const session = requireSession();
  const tenant = getTenant(session.tenantId);
  if (!hasPermission(session, 'returns.file', tenant?.settings)) {
    throw new Error('You do not have permission to file returns.');
  }

  const ret = returnService.getReturnById(returnId);
  const client = ret ? clientService.getClientById(ret.clientId) : null;
  const checks = runPreFilingChecks(ret, client);
  if (!checks.canFile) {
    throw new Error(checks.errors[0]);
  }

  const itrJson = buildItrJson(ret, client);
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    onAttempt?.(attempt, MAX_ATTEMPTS);
    try {
      const res = await eriClient.submitReturn({
        returnId: ret.id,
        pan: client.pan,
        ay: ret.ay,
        itrForm: ret.itrForm,
        itrJson,
        attempt,
      });

      const now = res.filedAt || new Date().toISOString();
      const updated = db.update('returns', ret.id, {
        status: 'Filed',
        ackNumber: res.ackNumber,
        filedAt: now,
        filingError: null,
        statusHistory: [
          ...(ret.statusHistory || []),
          {
            status: 'Filed',
            by: session.name,
            at: now,
            note: `Filed via ERI (Ack: ${res.ackNumber})`,
          },
        ],
      });

      auditService.log('return_filed', `Filed ${ret.itrForm} for ${client.pan} (Ack: ${res.ackNumber})`);
      notificationService.add({
        type: 'success',
        title: 'Return Filed',
        message: `${client.name} (${ret.itrForm}) filed. Ack: ${res.ackNumber}`,
        returnId: ret.id,
      });

      return updated;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_ATTEMPTS) {
        const waitMs = backoffMs[attempt - 1] ?? 2000;
        if (waitMs > 0) await sleep(waitMs);
      }
    }
  }

  db.update('returns', ret.id, {
    filingError: lastError?.message || 'ERI submission failed after 3 attempts.',
  });
  auditService.log('return_filing_failed', `Filing failed for ${client.pan}: ${lastError?.message}`);
  notificationService.add({
    type: 'danger',
    title: 'Filing Failed',
    message: `${client.name}: ${lastError?.message}`,
    returnId: ret.id,
  });

  throw lastError;
}

// --- Bulk Filing Queue (persisted in localStorage) ---

export function getFilingQueue() {
  const session = requireSession();
  return db
    .get('filing_queue', [])
    .filter((item) => item.tenantId === session.tenantId);
}

function updateQueueItem(id, patch) {
  const all = db.get('filing_queue', []);
  const next = all.map((item) => (item.id === id ? { ...item, ...patch } : item));
  db.set('filing_queue', next);
  return next;
}

export function enqueueReturns(returnIds) {
  const session = requireSession();
  const existing = db.get('filing_queue', []);
  const queuedIds = new Set(
    existing
      .filter((q) => q.tenantId === session.tenantId && ['Queued', 'Running'].includes(q.state))
      .map((q) => q.returnId)
  );

  const additions = [];
  for (const returnId of returnIds) {
    if (queuedIds.has(returnId)) continue;
    const ret = returnService.getReturnById(returnId);
    if (!ret || ret.status !== 'Approved') continue;
    const client = clientService.getClientById(ret.clientId);
    additions.push({
      id: db.generateId('fq'),
      tenantId: session.tenantId,
      returnId: ret.id,
      clientName: client?.name || 'Client',
      pan: client?.pan || '',
      itrForm: ret.itrForm,
      state: 'Queued',
      attempt: 0,
      error: '',
      createdAt: new Date().toISOString(),
    });
  }

  db.set('filing_queue', [...additions, ...existing]);
  return additions;
}

export function retryFailedQueueItems() {
  const session = requireSession();
  const all = db.get('filing_queue', []);
  const next = all.map((item) =>
    item.tenantId === session.tenantId && item.state === 'Failed'
      ? { ...item, state: 'Queued', attempt: 0, error: '' }
      : item
  );
  db.set('filing_queue', next);
}

export function cancelQueuedItems() {
  const session = requireSession();
  const all = db.get('filing_queue', []);
  const next = all.filter(
    (item) => !(item.tenantId === session.tenantId && item.state === 'Queued')
  );
  db.set('filing_queue', next);
}

export async function processFilingQueue({
  onUpdate,
  concurrency = 2,
  backoffMs = DEFAULT_BACKOFF_MS,
} = {}) {
  const session = requireSession();
  // Reset any stale 'Running' items from a previous interrupted page load back to 'Queued'
  const all = db.get('filing_queue', []);
  const normalized = all.map((item) =>
    item.tenantId === session.tenantId && item.state === 'Running'
      ? { ...item, state: 'Queued' }
      : item
  );
  db.set('filing_queue', normalized);
  onUpdate?.(getFilingQueue());

  const pending = normalized.filter(
    (item) => item.tenantId === session.tenantId && item.state === 'Queued'
  );
  let cursor = 0;

  async function worker() {
    while (cursor < pending.length) {
      const idx = cursor;
      cursor += 1;
      const item = pending[idx];

      // Re-check in case user cancelled
      const current = getFilingQueue().find((q) => q.id === item.id);
      if (!current || current.state !== 'Queued') continue;

      updateQueueItem(item.id, { state: 'Running', attempt: 1, error: '' });
      onUpdate?.(getFilingQueue());

      try {
        await fileSingleReturn(item.returnId, {
          backoffMs,
          onAttempt: (attempt) => {
            updateQueueItem(item.id, {
              state: attempt > 1 ? `Retrying ${attempt}/${MAX_ATTEMPTS}` : 'Running',
              attempt,
            });
            onUpdate?.(getFilingQueue());
          },
        });
        updateQueueItem(item.id, { state: 'Filed', error: '' });
      } catch (err) {
        updateQueueItem(item.id, { state: 'Failed', error: err.message });
      }
      onUpdate?.(getFilingQueue());
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, pending.length || 1) }, () => worker());
  await Promise.all(workers);
  return getFilingQueue();
}

// --- E-Verification ---

export function getVerificationDaysLeft(ret) {
  if (!ret || ret.status !== 'Filed' || !ret.filedAt) return null;
  const filedMs = new Date(ret.filedAt).getTime();
  const deadlineMs = filedMs + 30 * 24 * 60 * 60 * 1000;
  return Math.ceil((deadlineMs - Date.now()) / (24 * 60 * 60 * 1000));
}

export async function verifyReturn(returnId, payload) {
  assertWritable();
  const session = requireSession();
  const ret = returnService.getReturnById(returnId);
  if (!ret) throw new Error('Return not found.');
  if (ret.status !== 'Filed') {
    throw new Error(`Only Filed returns can be e-verified (current status: ${ret.status}).`);
  }

  const client = clientService.getClientById(ret.clientId);
  const pan = client?.pan || '';

  if (payload.mode === 'ITR-V by Post') {
    const now = new Date().toISOString();
    const updated = db.update('returns', ret.id, {
      physicalVerificationPending: true,
      verificationMode: 'ITR-V by Post',
      statusHistory: [
        ...(ret.statusHistory || []),
        { status: 'Filed', by: session.name, at: now, note: 'ITR-V sent by post (Physical verification pending)' },
      ],
    });
    auditService.log('return_itrv_post', `Marked ITR-V by post for ${pan}`);
    return updated;
  }

  let res;
  if (payload.mode === 'Aadhaar OTP') {
    res = await eriClient.verifyAadhaarOtp({ returnId, pan, otp: payload.otp });
  } else if (payload.mode === 'EVC') {
    res = await eriClient.verifyEvc({ returnId, pan, evc: payload.evc, source: payload.source || 'Bank' });
  } else if (payload.mode === 'Net Banking') {
    res = await eriClient.verifyNetBanking({ returnId, pan, bankName: payload.bankName });
  } else if (payload.mode === 'DSC') {
    res = await eriClient.verifyDsc({ returnId, pan, dscSerial: payload.dscSerial });
  } else {
    throw new Error('Unsupported verification mode.');
  }

  const now = res.verifiedAt || new Date().toISOString();
  const updated = db.update('returns', ret.id, {
    status: 'Verified',
    verifiedAt: now,
    verificationMode: res.mode,
    physicalVerificationPending: false,
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: 'Verified', by: session.name, at: now, note: `E-verified via ${res.mode}` },
    ],
  });

  auditService.log('return_verified', `Verified ${ret.itrForm} for ${pan} via ${res.mode}`);
  notificationService.add({
    type: 'success',
    title: 'Return E-Verified',
    message: `${client?.name} verified via ${res.mode}`,
    returnId: ret.id,
  });

  return updated;
}

// --- Status Refresh, Refund & 143(1) ---

export async function refreshReturnStatus(returnId) {
  requireSession();
  const ret = returnService.getReturnById(returnId);
  if (!ret) throw new Error('Return not found.');

  const cfg = eriClient.getEriConfig();
  if (ret.status !== 'Verified' && !(cfg.fastForward && ret.status === 'Filed')) {
    throw new Error('Only Verified returns can be refreshed for CPC processing.');
  }

  const client = clientService.getClientById(ret.clientId);
  const taxSummary = returnService.computeReturnTaxSummary(ret);
  const res = await eriClient.getReturnStatus({
    returnId: ret.id,
    pan: client?.pan || '',
    ackNumber: ret.ackNumber || '000000000000000',
    taxSummary,
  });

  const now = new Date().toISOString();
  const updated = db.update('returns', ret.id, {
    status: res.status,
    processedAt: now,
    processingOutcome: res,
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: res.status, by: 'CPC / ERI', at: now, note: res.outcome },
    ],
  });

  noticeService.ensureNoticeFromOutcome(updated);

  auditService.log('return_status_refreshed', `Status refreshed for ${client?.pan}: ${res.outcome}`);
  if (res.refundAmount > 0 && res.outcome.includes('Refund Issued')) {
    notificationService.add({
      type: 'success',
      title: 'Refund Issued',
      message: `${client?.name}: ₹${res.refundAmount.toLocaleString('en-IN')} credited to A/c ending ${res.bankLast4}`,
      returnId: ret.id,
    });
  } else if (res.demandAmount > 0) {
    notificationService.add({
      type: 'warning',
      title: 'Demand Raised u/s 143(1)',
      message: `${client?.name}: ₹${res.demandAmount.toLocaleString('en-IN')} (${res.demandReason})`,
      returnId: ret.id,
    });
  }

  return updated;
}

export async function fetchIntimation143_1(returnId) {
  const ret = returnService.getReturnById(returnId);
  if (!ret) throw new Error('Return not found.');
  const client = clientService.getClientById(ret.clientId);
  const taxSummary = returnService.computeReturnTaxSummary(ret);

  const intimation = await eriClient.getIntimation143_1({
    returnId: ret.id,
    pan: client?.pan || '',
    ackNumber: ret.ackNumber || '000000000000000',
    taxSummary,
  });

  db.update('returns', ret.id, { intimation143_1: intimation });
  return intimation;
}
