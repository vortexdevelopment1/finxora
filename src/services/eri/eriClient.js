import { getSession } from '../authService';
import * as db from '../db';

const ERROR_CATALOG = [
  { code: 'ERI_TIMEOUT', message: 'Gateway timed out waiting for CPC response.' },
  { code: 'ERI_SESSION_EXPIRED', message: 'ERI session token expired. Re-authenticate and retry.' },
  { code: 'SCHEMA_VALIDATION', message: 'ITR XML/JSON schema validation failed at ERI.' },
  { code: 'PORTAL_UNAVAILABLE', message: 'Income Tax e-Filing portal is temporarily unavailable.' },
];

export function getEriConfig() {
  return (
    db.get('eri_config', null) || {
      failureRate: 0.1,
      portalDown: false,
      fastForward: false,
      minDelayMs: 800,
      maxDelayMs: 2500,
    }
  );
}

export function setEriConfig(patch) {
  const next = { ...getEriConfig(), ...patch };
  db.set('eri_config', next);
  return next;
}

export function getEriLogs() {
  return db.get('eri_logs', []);
}

function maskPan(pan) {
  const s = String(pan || '').toUpperCase();
  if (s.length !== 10) return s;
  return `${s.slice(0, 2)}XXXXX${s.slice(7)}`;
}

function sanitizePayload(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const REDACT_KEYS = new Set(['password', 'portalPassword', 'portalPasswordEnc', 'otp', 'evc']);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACT_KEYS.has(k)) {
      out[k] = '[REDACTED]';
    } else if (k.toLowerCase() === 'pan' && typeof v === 'string') {
      out[k] = maskPan(v);
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = sanitizePayload(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callEri(endpoint, { returnId = null, payload = {}, attempt = 1 }, handler) {
  const cfg = getEriConfig();
  const session = getSession();
  const start = Date.now();
  const min = cfg.minDelayMs ?? 800;
  const max = cfg.maxDelayMs ?? 2500;
  const delay = min + Math.floor(Math.random() * Math.max(0, max - min));
  if (delay > 0) await sleep(delay);

  const durationMs = Math.max(1, Date.now() - start);
  const maskedRequest = sanitizePayload(payload);

  const shouldFail = cfg.portalDown || Math.random() < (cfg.failureRate ?? 0.1);
  if (shouldFail) {
    const errItem = cfg.portalDown
      ? ERROR_CATALOG[3]
      : ERROR_CATALOG[Math.floor(Math.random() * ERROR_CATALOG.length)];

    const logEntry = {
      id: db.generateId('eri'),
      tenantId: session?.tenantId || null,
      returnId,
      endpoint,
      maskedRequest,
      response: { errorCode: errItem.code, message: errItem.message },
      status: 'FAILED',
      errorCode: errItem.code,
      durationMs,
      attempt,
      userId: session?.userId || null,
      timestamp: new Date().toISOString(),
    };
    db.set('eri_logs', [logEntry, ...getEriLogs()]);
    const err = new Error(`${errItem.code}: ${errItem.message}`);
    err.code = errItem.code;
    throw err;
  }

  const response = handler();
  const logEntry = {
    id: db.generateId('eri'),
    tenantId: session?.tenantId || null,
    returnId,
    endpoint,
    maskedRequest,
    response,
    status: 'SUCCESS',
    errorCode: null,
    durationMs,
    attempt,
    userId: session?.userId || null,
    timestamp: new Date().toISOString(),
  };
  db.set('eri_logs', [logEntry, ...getEriLogs()]);
  return response;
}

function generate15DigitAck() {
  let digits = '';
  for (let i = 0; i < 15; i += 1) {
    digits += Math.floor(i === 0 ? 1 + Math.random() * 8 : Math.random() * 10);
  }
  return digits;
}

export async function submitReturn({ returnId, pan, ay, itrForm, itrJson, attempt = 1 }) {
  return callEri(
    '/eri/v2/itr/submit',
    { returnId, payload: { pan, ay, itrForm, summaryKeys: Object.keys(itrJson || {}) }, attempt },
    () => ({
      ackNumber: generate15DigitAck(),
      filedAt: new Date().toISOString(),
      status: 'Filed',
    })
  );
}

export async function sendAadhaarOtp({ returnId, pan, mobile }) {
  return callEri('/eri/v2/everify/aadhaar-otp/send', { returnId, payload: { pan, mobile } }, () => ({
    txnId: db.generateId('aadhaar'),
    sentTo: mobile ? `XXXXXX${String(mobile).slice(-4)}` : 'XXXXXX0000',
  }));
}

export async function verifyAadhaarOtp({ returnId, pan, otp }) {
  return callEri('/eri/v2/everify/aadhaar-otp/verify', { returnId, payload: { pan, otp } }, () => ({
    verified: true,
    mode: 'Aadhaar OTP',
    verifiedAt: new Date().toISOString(),
  }));
}

export async function generateEvc({ returnId, pan, source = 'Bank' }) {
  return callEri('/eri/v2/everify/evc/generate', { returnId, payload: { pan, source } }, () => ({
    txnId: db.generateId('evc'),
    source,
  }));
}

export async function verifyEvc({ returnId, pan, evc, source = 'Bank' }) {
  return callEri('/eri/v2/everify/evc/verify', { returnId, payload: { pan, evc, source } }, () => ({
    verified: true,
    mode: `EVC (${source})`,
    verifiedAt: new Date().toISOString(),
  }));
}

export async function verifyNetBanking({ returnId, pan, bankName }) {
  return callEri('/eri/v2/everify/netbanking', { returnId, payload: { pan, bankName } }, () => ({
    verified: true,
    mode: `Net Banking (${bankName || 'Partner Bank'})`,
    verifiedAt: new Date().toISOString(),
  }));
}

export async function verifyDsc({ returnId, pan, dscSerial }) {
  return callEri('/eri/v2/everify/dsc', { returnId, payload: { pan, dscSerial } }, () => ({
    verified: true,
    mode: `DSC (${dscSerial || 'Token'})`,
    verifiedAt: new Date().toISOString(),
  }));
}

export async function getReturnStatus({ returnId, pan, ackNumber, taxSummary }) {
  return callEri('/eri/v2/itr/status', { returnId, payload: { pan, ackNumber } }, () => {
    const net = taxSummary?.netPayableOrRefund ?? 0;
    const outcomes = [
      {
        status: 'Processed',
        outcome: 'Processed – Refund Issued',
        refundAmount: net < 0 ? Math.abs(net) : 14250,
        refundDate: new Date().toISOString().slice(0, 10),
        bankLast4: '1001',
      },
      {
        status: 'Processed',
        outcome: 'Processed – No Demand / No Refund',
        refundAmount: 0,
      },
      {
        status: 'Processed',
        outcome: 'Demand Raised u/s 143(1)',
        demandAmount: 18400,
        demandReason: 'TDS mismatch between Form 26AS and Schedule TDS',
      },
      {
        status: 'Defective',
        outcome: 'Defective Return u/s 139(9)',
        defectReason: 'Gross receipts in Schedule BP differ from 26AS/AIS.',
      },
      {
        status: 'Processed',
        outcome: 'Refund Failed',
        refundAmount: net < 0 ? Math.abs(net) : 8500,
        failureReason: 'Bank account not pre-validated for E-Refund.',
      },
    ];
    return outcomes[Math.floor(Math.random() * outcomes.length)];
  });
}

export async function getRefundStatus({ returnId, pan, ackNumber }) {
  return callEri('/eri/v2/refund/status', { returnId, payload: { pan, ackNumber } }, () => ({
    status: 'Issued',
    utr: `UTR${Date.now().toString().slice(-10)}`,
  }));
}

export async function getIntimation143_1({ returnId, pan, ackNumber, taxSummary }) {
  return callEri('/eri/v2/itr/intimation-143-1', { returnId, payload: { pan, ackNumber } }, () => {
    const base = taxSummary?.comparison?.[taxSummary.activeRegime] || {};
    const heads = base.heads || {};
    const cpcOtherSources = (heads.otherSources || 0) + 4500;
    const cpcGti =
      (heads.salary || 0) +
      (heads.houseProperty || 0) +
      (heads.business || 0) +
      (heads.capitalGains || 0) +
      cpcOtherSources;

    return {
      ackNumber,
      din: `CPC/2526/${Math.floor(1000000 + Math.random() * 8999999)}`,
      orderDate: new Date().toISOString().slice(0, 10),
      rows: [
        { head: 'Salary', asFiled: heads.salary || 0, asPerCpc: heads.salary || 0 },
        { head: 'House Property', asFiled: heads.houseProperty || 0, asPerCpc: heads.houseProperty || 0 },
        { head: 'Business / Profession', asFiled: heads.business || 0, asPerCpc: heads.business || 0 },
        { head: 'Capital Gains', asFiled: heads.capitalGains || 0, asPerCpc: heads.capitalGains || 0 },
        { head: 'Other Sources', asFiled: heads.otherSources || 0, asPerCpc: cpcOtherSources },
        { head: 'Gross Total Income', asFiled: base.grossTotalIncome || 0, asPerCpc: cpcGti },
        {
          head: 'Deductions (Ch VI-A)',
          asFiled: base.deductions?.totalAllowed || 0,
          asPerCpc: base.deductions?.totalAllowed || 0,
        },
        {
          head: 'Total Tax Liability',
          asFiled: base.totalLiability || 0,
          asPerCpc: (base.totalLiability || 0) + 1400,
        },
      ],
    };
  });
}

export async function getNotices({ pan, ay = 'AY 2025-26' }) {
  return callEri('/eri/v2/notices/list', { payload: { pan, ay } }, () => {
    const issueDate = new Date().toISOString().slice(0, 10);
    const dueDate = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return [
      {
        din: `ITBA/COM/F/143(1)(a)/${Math.floor(10000000 + Math.random() * 89999999)}`,
        section: '143(1)(a)',
        ay,
        issueDate,
        dueDate,
        summary: 'Proposed adjustment u/s 143(1)(a) for interest income mismatch in AIS.',
      },
    ];
  });
}

export async function submitNoticeResponse({ returnId = null, pan, din, responseText }) {
  return callEri('/eri/v2/notices/respond', { returnId, payload: { pan, din, len: responseText?.length || 0 } }, () => ({
    referenceNumber: `RESP${Date.now().toString().slice(-10)}`,
    filedAt: new Date().toISOString(),
    status: 'Response filed',
  }));
}

function deterministicSeed(pan, ay) {
  const str = `${String(pan || '').toUpperCase()}_${String(ay || '')}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildDeterministicPortalData(pan, ay) {
  const seed = deterministicSeed(pan, ay);
  const salaryGross = 900000 + (seed % 12) * 75000;
  const savingsInt = 8500 + (seed % 9) * 1500;
  const fdInt = 22000 + (seed % 11) * 4000;
  const dividend = 6000 + (seed % 7) * 2500;
  const sftSale = 180000 + (seed % 5) * 40000;
  const mfRedemption = 95000 + (seed % 4) * 20000;
  const rentReceived = seed % 3 === 0 ? 180000 : 0;
  const salaryTds = Math.round(salaryGross * 0.08);
  const bankTds = Math.round(fdInt * 0.1);
  const advTax = (seed % 4) * 5000;

  return {
    salaryGross,
    savingsInt,
    fdInt,
    dividend,
    sftSale,
    mfRedemption,
    rentReceived,
    salaryTds,
    bankTds,
    advTax,
    employerName: 'Apex Technologies Pvt Ltd',
    employerTan: 'MUMA12345B',
    bankName: 'HDFC Bank Ltd',
    bankTan: 'MUMH00412A',
  };
}

export async function getAIS({ returnId = null, pan, ay = 'AY 2025-26' }) {
  return callEri('/eri/v2/ais/fetch', { returnId, payload: { pan, ay } }, () => {
    const d = buildDeterministicPortalData(pan, ay);
    return {
      pan: maskPan(pan),
      ay,
      salary: [{ employer: d.employerName, tan: d.employerTan, amount: d.salaryGross }],
      savingsInterest: d.savingsInt,
      fdInterest: d.fdInt,
      dividend: d.dividend,
      sftSecurities: d.sftSale,
      mfRedemptions: d.mfRedemption,
      rentReceived: d.rentReceived,
      tdsEntries: [
        { deductor: d.employerName, tan: d.employerTan, section: '192', amount: d.salaryTds },
        { deductor: d.bankName, tan: d.bankTan, section: '194A', amount: d.bankTds },
      ],
    };
  });
}

export async function getTIS({ returnId = null, pan, ay = 'AY 2025-26' }) {
  return callEri('/eri/v2/tis/fetch', { returnId, payload: { pan, ay } }, () => {
    const d = buildDeterministicPortalData(pan, ay);
    return {
      pan: maskPan(pan),
      ay,
      categories: [
        { category: 'Salary', processedValue: d.salaryGross, derivedValue: d.salaryGross },
        { category: 'Interest from Savings', processedValue: d.savingsInt, derivedValue: d.savingsInt },
        { category: 'Interest from Deposit', processedValue: d.fdInt, derivedValue: d.fdInt },
        { category: 'Dividend', processedValue: d.dividend, derivedValue: d.dividend },
        { category: 'Rent Received', processedValue: d.rentReceived, derivedValue: d.rentReceived },
      ],
    };
  });
}

export async function get26AS({ returnId = null, pan, ay = 'AY 2025-26' }) {
  return callEri('/eri/v2/26as/fetch', { returnId, payload: { pan, ay } }, () => {
    const d = buildDeterministicPortalData(pan, ay);
    return {
      pan: maskPan(pan),
      ay,
      tdsByDeductor: [
        {
          name: d.employerName,
          tan: d.employerTan,
          section: '192',
          amountCredited: d.salaryGross,
          tdsDeducted: d.salaryTds,
        },
        {
          name: d.bankName,
          tan: d.bankTan,
          section: '194A',
          amountCredited: d.fdInt,
          tdsDeducted: d.bankTds,
        },
      ],
      taxPayments:
        d.advTax > 0
          ? [
              {
                bsrCode: '0510002',
                challanNo: '48219',
                date: '2025-03-14',
                amount: d.advTax,
                type: 'Advance Tax',
              },
            ]
          : [],
      totalTds: d.salaryTds + d.bankTds,
      totalAdvanceTax: d.advTax,
    };
  });
}

export async function getPrefill({ returnId = null, pan, ay = 'AY 2025-26' }) {
  return callEri('/eri/v2/prefill/fetch', { returnId, payload: { pan, ay } }, () => {
    const d = buildDeterministicPortalData(pan, ay);
    return {
      pan: maskPan(pan),
      ay,
      salaryGross: d.salaryGross,
      savingsInterest: d.savingsInt,
      fdInterest: d.fdInt,
      dividend: d.dividend,
      tds: d.salaryTds + d.bankTds,
      advanceTax: d.advTax,
    };
  });
}
