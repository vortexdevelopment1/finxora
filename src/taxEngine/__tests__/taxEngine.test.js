import { describe, expect, it } from 'vitest';
import { computeTax } from '../compute';
import { emptyReturn } from '../returnModel';

describe('Finxora M6 Pure Tax Engine', () => {
  it('1. AY 2026-27, new regime, salary gross 12,75,000 -> taxable 12,00,000, tax 0', () => {
    const r = emptyReturn('AY 2026-27');
    r.salary.gross = 1275000;
    const res = computeTax(r, 'new');

    expect(res.totalIncome).toBe(1200000);
    expect(res.totalLiability).toBe(0);
  });

  it('2. AY 2026-27, new regime, total income 12,10,000 -> marginal relief, tax 10,000 + cess 400 = 10,400', () => {
    const r = emptyReturn('AY 2026-27');
    r.business.otherBusinessIncome = 1210000;
    const res = computeTax(r, 'new');

    expect(res.totalIncome).toBe(1210000);
    expect(res.marginalRelief).toBe(51500);
    expect(res.normalTax - res.marginalRelief).toBe(10000);
    expect(res.cess).toBe(400);
    expect(res.totalLiability).toBe(10400);
  });

  it('3. AY 2025-26, new regime, total income 7,00,000 -> tax 0 after 87A rebate', () => {
    const r = emptyReturn('AY 2025-26');
    r.business.otherBusinessIncome = 700000;
    const res = computeTax(r, 'new');

    expect(res.totalIncome).toBe(700000);
    expect(res.rebate87A).toBe(20000);
    expect(res.totalLiability).toBe(0);
  });

  it('4. AY 2025-26, old regime, <60, salary 10,00,000, 80C 1,50,000, 80D self 25,000 -> taxable 7,75,000, tax 67,500 + cess 2,700 = 70,200', () => {
    const r = emptyReturn('AY 2025-26');
    r.taxpayer.age = 35;
    r.salary.gross = 1000000;
    r.deductions.c80C = 150000;
    r.deductions.d80D_self = 25000;
    const res = computeTax(r, 'old');

    expect(res.totalIncome).toBe(775000);
    expect(res.normalTax).toBe(67500);
    expect(res.cess).toBe(2700);
    expect(res.totalLiability).toBe(70200);
  });

  it('5. AY 2026-27, new regime, total income 20,00,000 -> tax 2,00,000 + cess 8,000 = 2,08,000', () => {
    const r = emptyReturn('AY 2026-27');
    r.business.otherBusinessIncome = 2000000;
    const res = computeTax(r, 'new');

    expect(res.totalIncome).toBe(2000000);
    expect(res.normalTax).toBe(200000);
    expect(res.cess).toBe(8000);
    expect(res.totalLiability).toBe(208000);
  });

  it('caps 80C at 1,50,000 in old regime and ignores 80C in new regime', () => {
    const r = emptyReturn('AY 2026-27');
    r.business.otherBusinessIncome = 1500000;
    r.deductions.c80C = 220000;

    const oldRes = computeTax(r, 'old');
    expect(oldRes.deductions.totalAllowed).toBe(150000);
    expect(oldRes.totalIncome).toBe(1350000);

    const newRes = computeTax(r, 'new');
    expect(newRes.deductions.totalAllowed).toBe(0);
    expect(newRes.totalIncome).toBe(1500000);
  });

  it('applies senior citizen basic exemption in old regime', () => {
    const r = emptyReturn('AY 2026-27');
    r.taxpayer.age = 68;
    r.business.otherBusinessIncome = 300000;

    const oldRes = computeTax(r, 'old');
    expect(oldRes.normalTax).toBe(0);
  });

  it('applies 1,25,000 exemption on LTCG u/s 112A', () => {
    const r = emptyReturn('AY 2026-27');
    r.capitalGains.ltcg112A = 225000;

    const res = computeTax(r, 'new');
    // Taxable 112A = 2,25,000 - 1,25,000 = 1,00,000 @ 12.5% = 12,500
    expect(res.specialTax).toBe(12500);
  });

  it('applies 10% surcharge at 60,00,000 total income', () => {
    const r = emptyReturn('AY 2026-27');
    r.business.otherBusinessIncome = 6000000;

    const res = computeTax(r, 'new');
    expect(res.surcharge).toBeGreaterThan(0);
    expect(res.surcharge).toBe(Math.round(res.normalTax * 0.1));
  });

  it('applies late fee 234F as 1,000 for <= 5L and 5,000 for > 5L', () => {
    const rLow = emptyReturn('AY 2026-27');
    rLow.business.otherBusinessIncome = 450000;
    rLow.dueDate = '2026-07-31';
    rLow.filingDate = '2026-09-15';
    expect(computeTax(rLow, 'new').lateFee234F).toBe(1000);

    const rHigh = emptyReturn('AY 2026-27');
    rHigh.business.otherBusinessIncome = 900000;
    rHigh.dueDate = '2026-07-31';
    rHigh.filingDate = '2026-09-15';
    expect(computeTax(rHigh, 'new').lateFee234F).toBe(5000);
  });
});
