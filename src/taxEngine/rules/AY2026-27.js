import { AY_2025_26 } from './AY2025-26';

/**
 * AY 2026-27 (FY 2025-26) Income Tax Rules Configuration
 * Source: Finance Act, 2025 (India)
 */
export const AY_2026_27 = {
  ...AY_2025_26,
  ay: 'AY 2026-27',
  fy: 'FY 2025-26',
  verified: false,
  dueDate: '2026-07-31',

  newRegime: {
    standardDeduction: 75000,
    familyPensionDeductionMax: 25000,
    slabs: [
      { upto: 400000, rate: 0 },
      { upto: 800000, rate: 0.05 },
      { upto: 1200000, rate: 0.1 },
      { upto: 1600000, rate: 0.15 },
      { upto: 2000000, rate: 0.2 },
      { upto: 2400000, rate: 0.25 },
      { upto: Infinity, rate: 0.3 },
    ],
    rebate87A: {
      maxIncome: 1200000,
      maxRebate: 60000,
      marginalRelief: true,
      allowOnSpecialCG: false,
    },
    surchargeCap: 0.25,
  },
};
