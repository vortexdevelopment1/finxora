/**
 * Plain framework-free Return Data Model shared by M6 Tax Engine and M5 Return Wizard.
 */
export function emptyReturn(ay = 'AY 2026-27') {
  return {
    ay,
    taxpayer: {
      status: 'Individual', // Individual | HUF | Firm | LLP | Company
      age: 35,
      residentialStatus: 'Resident', // Resident | RNOR | Non-resident
    },
    salary: {
      gross: 0,
      exemptAllowances: 0,
      perquisites: 0,
      professionalTax: 0,
      isPensioner: false,
      familyPension: 0,
    },
    houseProperty: [
      {
        type: 'self', // self | letOut | deemed
        rent: 0,
        municipalTax: 0,
        interestOnLoan: 0,
      },
    ],
    business: {
      presumptive44AD: 0,
      presumptive44ADA: 0,
      otherBusinessIncome: 0,
    },
    capitalGains: {
      stcg111A: 0,
      stcgOther: 0,
      ltcg112A: 0,
      ltcg112Other: 0,
    },
    otherSources: {
      savingsInterest: 0,
      fdInterest: 0,
      dividend: 0,
      winnings: 0,
      other: 0,
    },
    deductions: {
      c80C: 0,
      ccd1B: 0,
      ccd2: 0,
      d80D_self: 0,
      d80D_parents: 0,
      parentsSenior: false,
      e80E: 0,
      g80G: 0,
      tta80: 0,
      ttb80: 0,
    },
    taxesPaid: {
      tds: 0,
      tcs: 0,
      advanceTax: 0,
      selfAssessment: 0,
      advanceTaxSchedule: {
        q1: 0,
        q2: 0,
        q3: 0,
        q4: 0,
      },
    },
    filingDate: '',
    dueDate: '2026-07-31',
  };
}

export const SAMPLE_RETURNS = [
  {
    id: 'sample_salaried',
    label: 'Salaried Professional (₹14.5L + 80C/80D)',
    data: {
      ...emptyReturn('AY 2026-27'),
      taxpayer: { status: 'Individual', age: 32, residentialStatus: 'Resident' },
      salary: {
        gross: 1450000,
        exemptAllowances: 60000,
        perquisites: 0,
        professionalTax: 2400,
        isPensioner: false,
        familyPension: 0,
      },
      houseProperty: [{ type: 'self', rent: 0, municipalTax: 0, interestOnLoan: 180000 }],
      otherSources: { savingsInterest: 14000, fdInterest: 28000, dividend: 5000, winnings: 0, other: 0 },
      deductions: {
        c80C: 150000,
        ccd1B: 50000,
        ccd2: 40000,
        d80D_self: 25000,
        d80D_parents: 35000,
        parentsSenior: true,
        e80E: 0,
        g80G: 10000,
        tta80: 14000,
        ttb80: 0,
      },
      taxesPaid: {
        tds: 110000,
        tcs: 0,
        advanceTax: 0,
        selfAssessment: 0,
        advanceTaxSchedule: { q1: 0, q2: 0, q3: 0, q4: 0 },
      },
    },
  },
  {
    id: 'sample_senior_capgains',
    label: 'Senior Citizen (Pension + FD + LTCG 112A)',
    data: {
      ...emptyReturn('AY 2026-27'),
      taxpayer: { status: 'Individual', age: 67, residentialStatus: 'Resident' },
      salary: {
        gross: 720000,
        exemptAllowances: 0,
        perquisites: 0,
        professionalTax: 0,
        isPensioner: true,
        familyPension: 0,
      },
      capitalGains: { stcg111A: 60000, stcgOther: 0, ltcg112A: 250000, ltcg112Other: 0 },
      otherSources: { savingsInterest: 18000, fdInterest: 185000, dividend: 22000, winnings: 0, other: 0 },
      deductions: {
        c80C: 120000,
        ccd1B: 0,
        ccd2: 0,
        d80D_self: 45000,
        d80D_parents: 0,
        parentsSenior: false,
        e80E: 0,
        g80G: 0,
        tta80: 0,
        ttb80: 50000,
      },
      taxesPaid: {
        tds: 35000,
        tcs: 0,
        advanceTax: 15000,
        selfAssessment: 0,
        advanceTaxSchedule: { q1: 0, q2: 5000, q3: 5000, q4: 5000 },
      },
    },
  },
  {
    id: 'sample_hni_business',
    label: 'HNI Consultant (₹62L 44ADA + Surcharge)',
    data: {
      ...emptyReturn('AY 2026-27'),
      taxpayer: { status: 'Individual', age: 44, residentialStatus: 'Resident' },
      business: { presumptive44AD: 0, presumptive44ADA: 5800000, otherBusinessIncome: 0 },
      capitalGains: { stcg111A: 150000, stcgOther: 0, ltcg112A: 350000, ltcg112Other: 0 },
      otherSources: { savingsInterest: 12000, fdInterest: 95000, dividend: 80000, winnings: 0, other: 0 },
      deductions: {
        c80C: 150000,
        ccd1B: 50000,
        ccd2: 0,
        d80D_self: 25000,
        d80D_parents: 50000,
        parentsSenior: true,
        e80E: 45000,
        g80G: 25000,
        tta80: 10000,
        ttb80: 0,
      },
      taxesPaid: {
        tds: 580000,
        tcs: 0,
        advanceTax: 900000,
        selfAssessment: 0,
        advanceTaxSchedule: { q1: 135000, q2: 270000, q3: 270000, q4: 225000 },
      },
    },
  },
];
