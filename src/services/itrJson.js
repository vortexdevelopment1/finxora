import Ajv from 'ajv';
import { compareRegimes } from '../taxEngine/compute';

const ajv = new Ajv({ allErrors: true });

const BASE_ITR_SCHEMA = {
  type: 'object',
  required: ['schemaVersion', 'form', 'assessmentYear', 'taxpayer', 'incomeHeads', 'taxComputation'],
  properties: {
    schemaVersion: { type: 'string' },
    form: { type: 'string', enum: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4', 'ITR-5', 'ITR-6', 'ITR-7'] },
    assessmentYear: { type: 'string', minLength: 6 },
    taxpayer: {
      type: 'object',
      required: ['name', 'pan'],
      properties: {
        name: { type: 'string', minLength: 1 },
        pan: { type: 'string', pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$' },
      },
    },
    incomeHeads: { type: 'object' },
    taxComputation: {
      type: 'object',
      required: ['grossTotalIncome', 'totalIncome', 'totalLiability'],
      properties: {
        grossTotalIncome: { type: 'number', minimum: 0 },
        totalIncome: { type: 'number', minimum: 0 },
        totalLiability: { type: 'number', minimum: 0 },
      },
    },
    tdsSchedule: { type: 'array' },
    taxPaymentsSchedule: { type: 'array' },
    capitalGainsSummary: { type: 'object' },
    reconciliationNotes: { type: 'object' },
  },
};

const validateFn = ajv.compile(BASE_ITR_SCHEMA);

/**
 * Generates an extended ITR JSON payload including 26AS TDS, tax payments,
 * capital gains summary, and reconciliation notes.
 */
export function buildItrJson(ret, client) {
  const comparison = compareRegimes(ret.data);
  const activeRegime = ret.regime === 'auto' ? comparison.recommended : ret.regime;
  const computed = comparison[activeRegime];
  const f26as = ret.portalData?.f26as || {};

  return {
    schemaVersion: '1.1-DEMO',
    form: ret.itrForm,
    assessmentYear: ret.ay,
    returnType: ret.returnType,
    regime: activeRegime,
    taxpayer: {
      name: client?.name || '',
      pan: client?.pan || '',
      status: client?.status || ret.data?.taxpayer?.status,
      residentialStatus: ret.data?.taxpayer?.residentialStatus || 'Resident',
    },
    incomeHeads: computed.heads,
    deductions: {
      totalAllowed: computed.deductions.totalAllowed,
      items: computed.deductions.breakdown,
    },
    capitalGainsSummary: {
      totals: ret.data?.capitalGains || {},
      lineItems: ret.capitalGainsItems || [],
    },
    tdsSchedule: f26as.tdsByDeductor || [],
    taxPaymentsSchedule: f26as.taxPayments || [],
    reconciliationNotes: ret.reconciliationExplanations || {},
    carryForwardLosses: ret.carryForwardLosses || [],
    taxComputation: {
      grossTotalIncome: computed.grossTotalIncome,
      totalIncome: computed.totalIncome,
      normalTax: computed.normalTax,
      specialTax: computed.specialTax,
      rebate87A: computed.rebate87A,
      marginalRelief: computed.marginalRelief,
      surcharge: computed.surcharge,
      cess: computed.cess,
      totalLiability: computed.totalLiability,
      taxesPaid: computed.taxesPaid,
      netPayableOrRefund: computed.netPayableOrRefund,
    },
    refundBank: (client?.bankAccounts || []).find((b) => b.isRefundAccount) || null,
  };
}

export function validateItrJsonSchema(json) {
  const valid = validateFn(json);
  if (valid) return { valid: true, errors: [] };
  return {
    valid: false,
    errors: (validateFn.errors || []).map(
      (e) => `${e.instancePath || '/'} ${e.message}`
    ),
  };
}
