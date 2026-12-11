/**
 * AY 2025-26 (FY 2024-25) Income Tax Rules Configuration
 * Source: Finance (No. 2) Act, 2024 (India)
 * Note: For AY 2025-26, pre-23-July-2024 capital gains transfers had 15% (111A) and 10% (112A) rates;
 * this demo configuration uses post-23-July-2024 rates only.
 */
export const AY_2025_26 = {
  ay: 'AY 2025-26',
  fy: 'FY 2024-25',
  verified: false,
  dueDate: '2025-07-31',
  cessRate: 0.04,

  newRegime: {
    standardDeduction: 75000,
    familyPensionDeductionMax: 25000,
    slabs: [
      { upto: 300000, rate: 0 },
      { upto: 700000, rate: 0.05 },
      { upto: 1000000, rate: 0.1 },
      { upto: 1200000, rate: 0.15 },
      { upto: 1500000, rate: 0.2 },
      { upto: Infinity, rate: 0.3 },
    ],
    rebate87A: {
      maxIncome: 700000,
      maxRebate: 25000,
      marginalRelief: true,
      allowOnSpecialCG: false,
    },
    surchargeCap: 0.25,
  },

  oldRegime: {
    standardDeduction: 50000,
    familyPensionDeductionMax: 15000,
    slabsByAge: {
      below60: [
        { upto: 250000, rate: 0 },
        { upto: 500000, rate: 0.05 },
        { upto: 1000000, rate: 0.2 },
        { upto: Infinity, rate: 0.3 },
      ],
      senior60to79: [
        { upto: 300000, rate: 0 },
        { upto: 500000, rate: 0.05 },
        { upto: 1000000, rate: 0.2 },
        { upto: Infinity, rate: 0.3 },
      ],
      superSenior80Plus: [
        { upto: 500000, rate: 0 },
        { upto: 1000000, rate: 0.2 },
        { upto: Infinity, rate: 0.3 },
      ],
    },
    rebate87A: {
      maxIncome: 500000,
      maxRebate: 12500,
      marginalRelief: false,
      allowOnSpecialCG: false,
    },
    surchargeCap: 0.37,
    selfOccupiedHPInterestMax: 200000,
    deductionLimits: {
      c80C: 150000,
      ccd1B: 50000,
      d80D_self_below60: 25000,
      d80D_self_senior: 50000,
      d80D_parents_below60: 25000,
      d80D_parents_senior: 50000,
      tta80: 10000,
      ttb80: 50000,
    },
  },

  capitalGains: {
    stcg111ARate: 0.2,
    ltcg112ARate: 0.125,
    ltcg112AExemption: 125000,
    ltcg112OtherRate: 0.125,
  },

  surchargeSlabs: [
    { minExclusive: 50000000, rate: 0.37 },
    { minExclusive: 20000000, rate: 0.25 },
    { minExclusive: 10000000, rate: 0.15 },
    { minExclusive: 5000000, rate: 0.1 },
  ],
  specialSurchargeCap: 0.15, // 111A, 112A, and dividend

  feesAndInterest: {
    lateFee234F_high: 5000,
    lateFee234F_low: 1000,
    lateFee234F_threshold: 500000,
    monthlyInterestRate: 0.01,
  },

  entities: {
    firmLLP: { flatRate: 0.3, surchargeThreshold: 10000000, surchargeRate: 0.12 },
    company115BAA: { flatRate: 0.22, surchargeRate: 0.1 },
  },
};
