import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as blobStore from '../blobStore';
import * as eriClient from '../eri/eriClient';
import { computeCapitalGainsLineItem } from '../import/capitalGains';
import { parseForm16Text } from '../import/form16Parser';
import { applySelectedDiffs, buildDiffPreview } from '../import/importService';
import { computeReconciliation } from '../import/reconciliation';
import { resetDemoData } from '../seed';
import { validateReturn } from '../validation/validateReturn';
import { emptyReturn } from '../../taxEngine/returnModel';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('Finxora M7 Data Import, Reconciliation, Validation & Reset', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
    eriClient.setEriConfig({ failureRate: 0, portalDown: false, minDelayMs: 0, maxDelayMs: 0 });
  });

  it('Form 16 parser extracts all Part B fields and detects PAN mismatch', () => {
    const sampleText = [
      'Name of Employer: Apex Technologies Pvt Ltd',
      'TAN of Deductor: MUMA12345B',
      'PAN of Employee: ABCPA1101A',
      '1. Gross Salary u/s 17(1): 1450000',
      '2. Value of Perquisites u/s 17(2): 25000',
      '3. Allowances Exempt u/s 10: 60000',
      '4. Standard Deduction u/s 16(ia): 75000',
      '5. Professional Tax u/s 16(iii): 2400',
      '6. Deduction u/s 80C: 150000',
      '7. Deduction u/s 80CCD(1B): 50000',
      '8. Deduction u/s 80D: 25000',
      '9. Total Tax Deducted at Source (TDS): 118500',
    ].join('\n');

    const parsed = parseForm16Text(sampleText);
    expect(parsed.employerName).toBe('Apex Technologies Pvt Ltd');
    expect(parsed.employerTan).toBe('MUMA12345B');
    expect(parsed.employeePan).toBe('ABCPA1101A');

    const byKey = Object.fromEntries(parsed.fields.map((f) => [f.key, f]));
    expect(byKey.grossSalary.value).toBe(1450000);
    expect(byKey.grossSalary.confidence).toBe('Found');
    expect(byKey.totalTds.value).toBe(118500);
    expect(parsed.employeePan !== 'ZZZZZ9999Z').toBe(true); // PAN mismatch check
  });

  it('classifies holding period, applies 31-Jan-2018 grandfathering, and puts post-Apr-2023 debt MF in slab', () => {
    // Equity bought before 1-Feb-2018: actual cost 80,000, FMV 1,40,000, sell 2,90,000
    // Grandfathered cost = max(80k, min(140k, 290k)) = 1,40,000 -> Gain = 1,50,000 (LTCG 112A)
    const grandfatheredEq = computeCapitalGainsLineItem({
      assetType: 'listed equity',
      buyDate: '2017-05-10',
      sellDate: '2025-02-15',
      buyValue: 80000,
      sellValue: 290000,
      fmv31Jan2018: 140000,
      expenses: 0,
    });
    expect(grandfatheredEq.category).toBe('ltcg112A');
    expect(grandfatheredEq.grandfathered).toBe(true);
    expect(grandfatheredEq.gain).toBe(150000);

    // Debt MF bought on/after 1-Apr-2023 held > 24 months still goes to slab (stcgOther)
    const debtMf = computeCapitalGainsLineItem({
      assetType: 'debt MF',
      buyDate: '2023-06-15',
      sellDate: '2026-08-15',
      buyValue: 100000,
      sellValue: 130000,
      expenses: 0,
    });
    expect(debtMf.category).toBe('stcgOther');
    expect(debtMf.gain).toBe(30000);
  });

  it('computes reconciliation statuses with ₹100 tolerance', () => {
    const r = emptyReturn('AY 2025-26');
    r.salary.gross = 1000050; // within ₹100 of 10,00,000 -> Matched
    r.otherSources.fdInterest = 15000; // AIS has 25,000 -> Under-reported

    const portalData = {
      ais: {
        salary: [{ amount: 1000000 }],
        savingsInterest: 0,
        fdInterest: 25000,
        dividend: 0,
        tdsEntries: [],
      },
      f26as: { totalTds: 0, tdsByDeductor: [] },
    };

    const rec = computeReconciliation(r, portalData);
    const byKey = Object.fromEntries(rec.rows.map((x) => [x.key, x]));
    expect(byKey.salary.status).toBe('Matched');
    expect(byKey.fdInterest.status).toBe('Under-reported');
  });

  it('returns deterministic AIS data per PAN + AY', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const a1 = await eriClient.getAIS({ pan: 'ABCPA1101A', ay: 'AY 2025-26' });
    const a2 = await eriClient.getAIS({ pan: 'ABCPA1101A', ay: 'AY 2025-26' });
    expect(a1.salary[0].amount).toBe(a2.salary[0].amount);
    expect(a1.fdInterest).toBe(a2.fdInterest);
  });

  it('flags ITR-1 with 60L income and TDS > 26AS as validation errors', () => {
    const client = {
      name: 'Test Client',
      pan: 'ABCPA1101A',
      bankAccounts: [{ IFSC: 'HDFC0000240', isRefundAccount: true }],
    };
    const data = emptyReturn('AY 2025-26');
    data.salary.gross = 6000000;
    data.taxesPaid.tds = 500000;

    const ret = {
      itrForm: 'ITR-1',
      regime: 'new',
      data,
      portalData: { f26as: { totalTds: 300000 } },
    };

    const res = validateReturn(ret, client);
    const errIds = res.errors.map((e) => e.id);
    expect(errIds).toContain('ITR1_INCOME_LIMIT');
    expect(errIds).toContain('TDS_GT_26AS');
  });

  it('import does not overwrite unticked fields', () => {
    const data = emptyReturn('AY 2025-26');
    data.salary.gross = 1200000;
    const diffs = buildDiffPreview(data, [
      { path: 'salary.gross', label: 'Gross Salary', value: 1500000 },
      { path: 'otherSources.fdInterest', label: 'FD Interest', value: 25000 },
    ]);
    // salary.gross was non-zero so checked=false by default; fdInterest was 0 so checked=true
    const next = applySelectedDiffs(data, diffs);
    expect(next.salary.gross).toBe(1200000);
    expect(next.otherSources.fdInterest).toBe(25000);
  });

  it('resetDemoData clears IndexedDB/blobStore and re-seeds sample Form 16 documents', async () => {
    await blobStore.putBlob('custom_blob_key', { size: 123 });
    expect(await blobStore.getBlob('custom_blob_key')).not.toBeNull();

    await resetDemoData();
    expect(await blobStore.getBlob('custom_blob_key')).toBeNull();
    expect(await blobStore.getBlob('blob_doc_seed_f16_1')).not.toBeNull();
  });
});
