import { computeReconciliation } from '../import/reconciliation';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * Data-driven validation rules for ITR preparation & pre-filing checks.
 * Shape: { id, severity: 'error' | 'warning', message, step, fieldPath, check(ctx) }
 */
export const VALIDATION_RULES = [
  // --- ERRORS ---
  {
    id: 'MANDATORY_PERSONAL',
    severity: 'error',
    step: 'personal',
    fieldPath: 'taxpayer.residentialStatus',
    message: 'Client name and residential status are mandatory.',
    check: ({ client, data }) => !client?.name?.trim() || !data?.taxpayer?.residentialStatus,
  },
  {
    id: 'PAN_FORMAT',
    severity: 'error',
    step: 'personal',
    fieldPath: 'client.pan',
    message: 'Client PAN is missing or invalid (expected AAAAA9999A).',
    check: ({ client }) => !PAN_REGEX.test(String(client?.pan || '').toUpperCase()),
  },
  {
    id: 'REFUND_BANK_IFSC',
    severity: 'error',
    step: 'bank',
    fieldPath: 'bankAccounts',
    message: 'At least one bank account must be marked as Refund Account with a valid IFSC.',
    check: ({ client }) => {
      const bank = (client?.bankAccounts || []).find((b) => b.isRefundAccount);
      return !bank || !IFSC_REGEX.test(String(bank.IFSC || '').toUpperCase());
    },
  },
  {
    id: 'ITR1_INCOME_LIMIT',
    severity: 'error',
    step: 'summary',
    fieldPath: 'taxableIncome',
    message: 'ITR-1 cannot be used when total income exceeds ₹50,00,000. Switch to ITR-2/ITR-3.',
    check: ({ ret, activeTax }) => ret?.itrForm === 'ITR-1' && (activeTax?.totalIncome || 0) > 5000000,
  },
  {
    id: 'ITR1_CAPITAL_GAINS',
    severity: 'error',
    step: 'cg',
    fieldPath: 'capitalGains.stcg111A',
    message: 'ITR-1 cannot be used with STCG, LTCG Other, or LTCG 112A above ₹1,25,000.',
    check: ({ ret, data }) => {
      if (ret?.itrForm !== 'ITR-1') return false;
      const cg = data?.capitalGains || {};
      return (
        (Number(cg.stcg111A) || 0) > 0 ||
        (Number(cg.stcgOther) || 0) > 0 ||
        (Number(cg.ltcg112Other) || 0) > 0 ||
        (Number(cg.ltcg112A) || 0) > 125000
      );
    },
  },
  {
    id: 'TDS_GT_26AS',
    severity: 'error',
    step: 'taxes',
    fieldPath: 'taxesPaid.tds',
    message: 'TDS claimed in return exceeds total TDS credit available in Form 26AS.',
    check: ({ ret, data }) => {
      const f26asTds = ret?.portalData?.f26as?.totalTds;
      if (f26asTds === undefined || f26asTds === null) return false;
      return (Number(data?.taxesPaid?.tds) || 0) > Number(f26asTds);
    },
  },
  {
    id: 'HP_INTEREST_2L_OLD',
    severity: 'error',
    step: 'hp',
    fieldPath: 'houseProperty.0.interestOnLoan',
    message: 'Self-occupied House Property loan interest cannot exceed ₹2,00,000 in Old Regime.',
    check: ({ data, activeRegime }) => {
      if (activeRegime !== 'old') return false;
      return (data?.houseProperty || []).some(
        (hp) => hp.type === 'self' && (Number(hp.interestOnLoan) || 0) > 200000
      );
    },
  },
  {
    id: 'NEGATIVE_VALUES',
    severity: 'error',
    step: 'salary',
    fieldPath: 'salary.gross',
    message: 'Negative amounts are not allowed in income, deduction, or tax fields.',
    check: ({ data }) => {
      const nums = [
        data?.salary?.gross,
        data?.salary?.exemptAllowances,
        data?.business?.presumptive44AD,
        data?.business?.presumptive44ADA,
        data?.business?.otherBusinessIncome,
        data?.deductions?.c80C,
        data?.taxesPaid?.tds,
      ];
      return nums.some((n) => Number(n) < 0);
    },
  },

  // --- WARNINGS ---
  {
    id: 'ITR1_4_MULTI_HP',
    severity: 'warning',
    step: 'hp',
    fieldPath: 'houseProperty',
    message: 'ITR-1/ITR-4 normally allow only 1 house property (treated as warning in demo).',
    check: ({ ret, data }) =>
      ['ITR-1', 'ITR-4'].includes(ret?.itrForm) && (data?.houseProperty?.length || 0) > 1,
  },
  {
    id: 'AIS_MISMATCH',
    severity: 'warning',
    step: 'reconciliation',
    fieldPath: 'reconciliation',
    message: 'Unexplained AIS/26AS reconciliation mismatch exists.',
    check: ({ ret, data }) => {
      if (!ret?.portalData?.ais && !ret?.portalData?.f26as) return false;
      const rec = computeReconciliation(data, ret.portalData, ret.reconciliationExplanations);
      return rec.unexplainedCount > 0;
    },
  },
  {
    id: 'NEW_REGIME_DEDUCTIONS',
    severity: 'warning',
    step: 'deductions',
    fieldPath: 'deductions.c80C',
    message: 'Chapter VI-A deductions (80C/80D) entered under New Regime — they will be ignored.',
    check: ({ data, activeRegime }) =>
      activeRegime === 'new' &&
      ((Number(data?.deductions?.c80C) || 0) > 0 || (Number(data?.deductions?.d80D_self) || 0) > 0),
  },
  {
    id: 'DEDUCTION_80C_LIMIT',
    severity: 'warning',
    step: 'deductions',
    fieldPath: 'deductions.c80C',
    message: 'Section 80C claimed exceeds the ₹1,50,000 statutory cap.',
    check: ({ data }) => (Number(data?.deductions?.c80C) || 0) > 150000,
  },
  {
    id: 'AIS_INTEREST_UNREPORTED',
    severity: 'warning',
    step: 'other',
    fieldPath: 'otherSources.fdInterest',
    message: 'AIS reports interest income that is not reported in Other Sources.',
    check: ({ ret, data }) => {
      const ais = ret?.portalData?.ais;
      if (!ais) return false;
      const aisInt = (Number(ais.savingsInterest) || 0) + (Number(ais.fdInterest) || 0);
      const retInt =
        (Number(data?.otherSources?.savingsInterest) || 0) +
        (Number(data?.otherSources?.fdInterest) || 0);
      return aisInt > 0 && retInt === 0;
    },
  },
  {
    id: 'HIGH_VALUE_SALARY',
    severity: 'warning',
    step: 'salary',
    fieldPath: 'salary.gross',
    message: 'High-value salary (> ₹1 Crore) detected; verify surcharge & Schedule AL if applicable.',
    check: ({ data }) => (Number(data?.salary?.gross) || 0) > 10000000,
  },
  {
    id: 'WINNINGS_NO_TDS',
    severity: 'warning',
    step: 'other',
    fieldPath: 'otherSources.winnings',
    message: 'Lottery/gaming winnings entered with ₹0 TDS; verify 30% TDS deduction.',
    check: ({ data }) =>
      (Number(data?.otherSources?.winnings) || 0) > 0 && (Number(data?.taxesPaid?.tds) || 0) === 0,
  },
  {
    id: 'MISSED_80TTA_OLD',
    severity: 'warning',
    step: 'deductions',
    fieldPath: 'deductions.tta80',
    message: 'Savings interest exists in Old Regime (<60) without claiming 80TTA deduction.',
    check: ({ data, activeRegime }) =>
      activeRegime === 'old' &&
      (Number(data?.taxpayer?.age) || 35) < 60 &&
      (Number(data?.otherSources?.savingsInterest) || 0) > 0 &&
      (Number(data?.deductions?.tta80) || 0) === 0,
  },
  {
    id: 'LATE_FEE_234F',
    severity: 'warning',
    step: 'summary',
    fieldPath: 'filingDate',
    message: 'Late filing fee u/s 234F is applicable on this return.',
    check: ({ activeTax }) => (activeTax?.lateFee234F || 0) > 0,
  },
];
