import { getRules } from './rules';

const fmt = (n) => new Intl.NumberFormat('en-IN').format(Math.round(n || 0));

function roundTo10(value) {
  return Math.round((Number(value) || 0) / 10) * 10;
}

function getAgeBucket(age) {
  const a = Number(age) || 35;
  if (a >= 80) return 'superSenior80Plus';
  if (a >= 60) return 'senior60to79';
  return 'below60';
}

function computeSlabTax(income, slabs) {
  let tax = 0;
  let prev = 0;
  for (const slab of slabs) {
    if (income <= prev) break;
    const taxableInSlab = Math.min(income, slab.upto) - prev;
    tax += taxableInSlab * slab.rate;
    prev = slab.upto;
  }
  return Math.round(tax);
}

function getSurchargeRate(totalIncome, rules, regimeConfig) {
  for (const s of rules.surchargeSlabs) {
    if (totalIncome > s.minExclusive) {
      return Math.min(s.rate, regimeConfig.surchargeCap);
    }
  }
  return 0;
}

function computeSurchargeWithRelief({
  totalIncome,
  normalTaxAfterRebate,
  specialTax,
  dividendIncome,
  slabs,
  rules,
  regimeConfig,
  workings,
}) {
  const rate = getSurchargeRate(totalIncome, rules, regimeConfig);
  if (rate === 0) return { surcharge: 0, marginalRelief: 0, rate: 0 };

  const totalBaseTax = normalTaxAfterRebate + specialTax;
  // Approximate dividend share of normal tax for 15% surcharge cap
  const normalIncomeEst = Math.max(1, totalIncome);
  const dividendTaxShare =
    dividendIncome > 0 ? Math.round(normalTaxAfterRebate * (dividendIncome / normalIncomeEst)) : 0;

  const uncappedNormalTax = Math.max(0, normalTaxAfterRebate - dividendTaxShare);
  const cappedSpecialTax = specialTax + dividendTaxShare;

  const specialRate = Math.min(rate, rules.specialSurchargeCap);
  const rawSurcharge = Math.round(uncappedNormalTax * rate + cappedSpecialTax * specialRate);

  // Check marginal relief at the active threshold
  const activeSlab = rules.surchargeSlabs.find((s) => totalIncome > s.minExclusive);
  let marginalRelief = 0;
  if (activeSlab) {
    const threshold = activeSlab.minExclusive;
    const excessIncome = totalIncome - threshold;
    const taxAtThreshold = computeSlabTax(threshold, slabs);
    const prevRate = getSurchargeRate(threshold, rules, regimeConfig);
    const taxPlusSurchargeAtThreshold = Math.round(taxAtThreshold * (1 + prevRate));
    const maxAllowedTotal = taxPlusSurchargeAtThreshold + excessIncome;
    const actualTotal = totalBaseTax + rawSurcharge;
    if (actualTotal > maxAllowedTotal) {
      marginalRelief = actualTotal - maxAllowedTotal;
      workings.push(
        `Surcharge marginal relief applied at ₹${fmt(threshold)} threshold: saved ₹${fmt(marginalRelief)}`
      );
    }
  }

  const finalSurcharge = Math.max(0, rawSurcharge - marginalRelief);
  workings.push(`Surcharge @ ${(rate * 100).toFixed(0)}% (15% cap on 111A/112A/dividend): ₹${fmt(finalSurcharge)}`);
  return { surcharge: finalSurcharge, marginalRelief, rate };
}

function monthsBetween(laterDateStr, earlierDateStr) {
  if (!laterDateStr || !earlierDateStr) return 0;
  const d1 = new Date(laterDateStr);
  const d2 = new Date(earlierDateStr);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d1 <= d2) return 0;
  const diffDays = Math.ceil((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, Math.ceil(diffDays / 30));
}

function computeEntityTax(returnData, rules, workings) {
  const status = returnData.taxpayer?.status;
  const isFirm = status === 'Firm' || status === 'LLP';
  const cfg = isFirm ? rules.entities.firmLLP : rules.entities.company115BAA;

  const hpTotal = (returnData.houseProperty || []).reduce(
    (sum, hp) => sum + Math.max(0, (Number(hp.rent) || 0) - (Number(hp.municipalTax) || 0)) * 0.7 - (Number(hp.interestOnLoan) || 0),
    0
  );
  const biz =
    (Number(returnData.business?.presumptive44AD) || 0) +
    (Number(returnData.business?.presumptive44ADA) || 0) +
    (Number(returnData.business?.otherBusinessIncome) || 0);
  const cg =
    (Number(returnData.capitalGains?.stcg111A) || 0) +
    (Number(returnData.capitalGains?.stcgOther) || 0) +
    (Number(returnData.capitalGains?.ltcg112A) || 0) +
    (Number(returnData.capitalGains?.ltcg112Other) || 0);
  const os =
    (Number(returnData.otherSources?.savingsInterest) || 0) +
    (Number(returnData.otherSources?.fdInterest) || 0) +
    (Number(returnData.otherSources?.dividend) || 0) +
    (Number(returnData.otherSources?.winnings) || 0) +
    (Number(returnData.otherSources?.other) || 0);

  const gti = Math.max(0, hpTotal + biz + cg + os);
  const totalIncome = roundTo10(gti);
  const normalTax = Math.round(totalIncome * cfg.flatRate);
  const surcharge = isFirm
    ? totalIncome > cfg.surchargeThreshold
      ? Math.round(normalTax * cfg.surchargeRate)
      : 0
    : Math.round(normalTax * cfg.surchargeRate);
  const cess = Math.round((normalTax + surcharge) * rules.cessRate);
  const totalLiability = normalTax + surcharge + cess;
  const taxesPaid =
    (Number(returnData.taxesPaid?.tds) || 0) +
    (Number(returnData.taxesPaid?.tcs) || 0) +
    (Number(returnData.taxesPaid?.advanceTax) || 0) +
    (Number(returnData.taxesPaid?.selfAssessment) || 0);

  workings.push(`${status} basic computation @ ${(cfg.flatRate * 100).toFixed(0)}%: ₹${fmt(normalTax)}`);
  if (surcharge > 0) workings.push(`Surcharge: ₹${fmt(surcharge)}`);
  workings.push(`Health & Education Cess @ 4%: ₹${fmt(cess)}`);

  return {
    ay: rules.ay,
    regime: isFirm ? 'firm' : 'company115BAA',
    verified: rules.verified,
    basicEntitySupport: true,
    heads: { salary: 0, houseProperty: Math.round(hpTotal), business: biz, capitalGains: cg, otherSources: os },
    grossTotalIncome: Math.round(gti),
    deductions: { totalAllowed: 0, breakdown: [] },
    totalIncome,
    normalTax,
    specialTax: 0,
    rebate87A: 0,
    marginalRelief: 0,
    surcharge,
    cess,
    interest234A: 0,
    interest234B: 0,
    interest234C: 0,
    lateFee234F: 0,
    totalLiability,
    taxesPaid,
    netPayableOrRefund: roundTo10(totalLiability - taxesPaid),
    workings,
  };
}

/**
 * Computes full income tax breakdown for a given returnData and regime ('new' | 'old').
 * Pure, framework-free function.
 */
export function computeTax(returnData, regime = 'new') {
  const rules = getRules(returnData?.ay);
  const workings = [];
  const status = returnData?.taxpayer?.status || 'Individual';

  if (status === 'Firm' || status === 'LLP' || status === 'Company') {
    return computeEntityTax(returnData, rules, workings);
  }

  const isNew = regime === 'new';
  const regimeConfig = isNew ? rules.newRegime : rules.oldRegime;

  // 1. Salary
  const sal = returnData.salary || {};
  const grossSal = (Number(sal.gross) || 0) + (Number(sal.perquisites) || 0);
  const netBeforeStd = Math.max(0, grossSal - (Number(sal.exemptAllowances) || 0));
  const stdDed = Math.min(netBeforeStd, regimeConfig.standardDeduction);
  const profTax = isNew ? 0 : Math.min(Math.max(0, netBeforeStd - stdDed), Number(sal.professionalTax) || 0);
  const salaryIncome = Math.max(0, netBeforeStd - stdDed - profTax);

  if (grossSal > 0) {
    workings.push(
      `Salary: Gross ₹${fmt(grossSal)} - Std Deduction ₹${fmt(stdDed)}${
        profTax > 0 ? ` - Prof Tax ₹${fmt(profTax)}` : ''
      } = ₹${fmt(salaryIncome)}`
    );
  }

  // 2. House Property
  let hpIncome = 0;
  for (const hp of returnData.houseProperty || []) {
    if (hp.type === 'self') {
      const interest = Number(hp.interestOnLoan) || 0;
      if (isNew) {
        if (interest > 0) {
          workings.push(`House Property (self-occupied) interest ₹${fmt(interest)} not allowed in New Regime`);
        }
      } else {
        const allowed = Math.min(interest, rules.oldRegime.selfOccupiedHPInterestMax);
        hpIncome -= allowed;
        if (interest > 0) {
          workings.push(`House Property (self-occupied) interest allowed: ₹${fmt(allowed)} (max ₹2,00,000)`);
        }
      }
    } else {
      const nav = Math.max(0, (Number(hp.rent) || 0) - (Number(hp.municipalTax) || 0));
      const std30 = Math.round(nav * 0.3);
      hpIncome += nav - std30 - (Number(hp.interestOnLoan) || 0);
    }
  }
  if (isNew && hpIncome < 0) {
    workings.push(`House Property loss ₹${fmt(Math.abs(hpIncome))} cannot be set off in New Regime`);
    hpIncome = 0;
  } else if (!isNew && hpIncome < -200000) {
    hpIncome = -200000;
  }

  // 3. Business / Profession
  const biz = returnData.business || {};
  const businessIncome =
    (Number(biz.presumptive44AD) || 0) +
    (Number(biz.presumptive44ADA) || 0) +
    (Number(biz.otherBusinessIncome) || 0);

  // 4. Capital Gains
  const cg = returnData.capitalGains || {};
  const stcg111A = Math.max(0, Number(cg.stcg111A) || 0);
  const stcgOther = Math.max(0, Number(cg.stcgOther) || 0);
  const ltcg112A = Math.max(0, Number(cg.ltcg112A) || 0);
  const ltcg112Other = Math.max(0, Number(cg.ltcg112Other) || 0);
  const capitalGainsTotal = stcg111A + stcgOther + ltcg112A + ltcg112Other;

  // 5. Other Sources
  const os = returnData.otherSources || {};
  const famPension = Number(sal.familyPension) || 0;
  const famPensionDed = famPension > 0 ? Math.min(Math.round(famPension / 3), regimeConfig.familyPensionDeductionMax) : 0;
  const dividendIncome = Math.max(0, Number(os.dividend) || 0);
  const otherSourcesIncome =
    (Number(os.savingsInterest) || 0) +
    (Number(os.fdInterest) || 0) +
    dividendIncome +
    (Number(os.winnings) || 0) +
    (Number(os.other) || 0) +
    Math.max(0, famPension - famPensionDed);

  const grossTotalIncome = Math.max(
    0,
    salaryIncome + hpIncome + businessIncome + capitalGainsTotal + otherSourcesIncome
  );

  // 6. Chapter VI-A Deductions
  const ded = returnData.deductions || {};
  const age = Number(returnData.taxpayer?.age) || 35;
  const isSenior = age >= 60;
  const dedBreakdown = [];

  const addDed = (label, claimed, allowed, reason) => {
    if (claimed <= 0) return;
    dedBreakdown.push({ label, claimed, allowed, reason });
    workings.push(
      allowed === claimed
        ? `${label}: ₹${fmt(allowed)} allowed`
        : `${label} claimed ₹${fmt(claimed)}, allowed ₹${fmt(allowed)} (${reason})`
    );
  };

  // 80CCD(2) allowed in both regimes
  addDed('80CCD(2)', Number(ded.ccd2) || 0, Number(ded.ccd2) || 0, 'Allowed in both regimes');

  if (isNew) {
    const oldOnlyItems = [
      ['80C', Number(ded.c80C) || 0],
      ['80CCD(1B)', Number(ded.ccd1B) || 0],
      ['80D (Self)', Number(ded.d80D_self) || 0],
      ['80D (Parents)', Number(ded.d80D_parents) || 0],
      ['80E', Number(ded.e80E) || 0],
      ['80G', Number(ded.g80G) || 0],
      ['80TTA', Number(ded.tta80) || 0],
      ['80TTB', Number(ded.ttb80) || 0],
    ];
    for (const [label, claimed] of oldOnlyItems) {
      addDed(label, claimed, 0, 'Not allowed in New Regime');
    }
  } else {
    const lim = rules.oldRegime.deductionLimits;
    addDed('80C', Number(ded.c80C) || 0, Math.min(Number(ded.c80C) || 0, lim.c80C), `Max ₹${fmt(lim.c80C)}`);
    addDed('80CCD(1B)', Number(ded.ccd1B) || 0, Math.min(Number(ded.ccd1B) || 0, lim.ccd1B), `Max ₹${fmt(lim.ccd1B)}`);

    const self80DMax = isSenior ? lim.d80D_self_senior : lim.d80D_self_below60;
    addDed('80D (Self)', Number(ded.d80D_self) || 0, Math.min(Number(ded.d80D_self) || 0, self80DMax), `Max ₹${fmt(self80DMax)}`);

    const par80DMax = ded.parentsSenior ? lim.d80D_parents_senior : lim.d80D_parents_below60;
    addDed('80D (Parents)', Number(ded.d80D_parents) || 0, Math.min(Number(ded.d80D_parents) || 0, par80DMax), `Max ₹${fmt(par80DMax)}`);

    addDed('80E', Number(ded.e80E) || 0, Number(ded.e80E) || 0, 'No upper limit');
    addDed('80G', Number(ded.g80G) || 0, Number(ded.g80G) || 0, 'As entered');

    if (isSenior) {
      addDed('80TTA', Number(ded.tta80) || 0, 0, 'Senior citizens claim 80TTB instead');
      addDed('80TTB', Number(ded.ttb80) || 0, Math.min(Number(ded.ttb80) || 0, lim.ttb80), `Max ₹${fmt(lim.ttb80)}`);
    } else {
      addDed('80TTA', Number(ded.tta80) || 0, Math.min(Number(ded.tta80) || 0, lim.tta80), `Max ₹${fmt(lim.tta80)}`);
      addDed('80TTB', Number(ded.ttb80) || 0, 0, 'Only for senior citizens (60+)');
    }
  }

  const rawDedSum = dedBreakdown.reduce((s, d) => s + d.allowed, 0);
  const specialCGIncome = stcg111A + ltcg112A + ltcg112Other;
  const maxDedBase = Math.max(0, grossTotalIncome - specialCGIncome);
  const totalDeductionsAllowed = Math.min(rawDedSum, maxDedBase);

  const totalIncome = roundTo10(Math.max(0, grossTotalIncome - totalDeductionsAllowed));
  workings.push(`Total Taxable Income (u/s 288A rounded): ₹${fmt(totalIncome)}`);

  // 7. Slab & Special-Rate Tax
  const slabs = isNew ? regimeConfig.slabs : regimeConfig.slabsByAge[getAgeBucket(age)];
  const normalIncome = Math.max(0, totalIncome - specialCGIncome);
  const normalTax = computeSlabTax(normalIncome, slabs);

  const stcg111ATax = Math.round(stcg111A * rules.capitalGains.stcg111ARate);
  const taxable112A = Math.max(0, ltcg112A - rules.capitalGains.ltcg112AExemption);
  const ltcg112ATax = Math.round(taxable112A * rules.capitalGains.ltcg112ARate);
  const ltcg112OtherTax = Math.round(ltcg112Other * rules.capitalGains.ltcg112OtherRate);
  const specialTax = stcg111ATax + ltcg112ATax + ltcg112OtherTax;

  if (normalTax > 0) workings.push(`Normal-rate slab tax on ₹${fmt(normalIncome)}: ₹${fmt(normalTax)}`);
  if (ltcg112A > 0) {
    workings.push(
      `LTCG 112A: ₹${fmt(ltcg112A)} - ₹${fmt(rules.capitalGains.ltcg112AExemption)} exemption = ₹${fmt(taxable112A)} @ 12.5% = ₹${fmt(ltcg112ATax)}`
    );
  }
  if (stcg111ATax > 0) workings.push(`STCG 111A @ 20%: ₹${fmt(stcg111ATax)}`);
  if (ltcg112OtherTax > 0) workings.push(`Other LTCG @ 12.5%: ₹${fmt(ltcg112OtherTax)}`);

  // 8. Rebate u/s 87A & Marginal Relief
  let rebate87A = 0;
  let marginalRelief = 0;
  const r87a = regimeConfig.rebate87A;
  const rebateEligibleTax = r87a.allowOnSpecialCG ? normalTax + specialTax : normalTax;

  if (totalIncome <= r87a.maxIncome) {
    rebate87A = Math.min(rebateEligibleTax, r87a.maxRebate);
    if (rebate87A > 0) {
      workings.push(`Rebate u/s 87A (income ≤ ₹${fmt(r87a.maxIncome)}): -₹${fmt(rebate87A)}`);
    }
  } else if (r87a.marginalRelief && normalTax > 0) {
    const excessIncome = totalIncome - r87a.maxIncome;
    if (normalTax > excessIncome) {
      marginalRelief = normalTax - excessIncome;
      workings.push(
        `87A Marginal Relief (excess over ₹${fmt(r87a.maxIncome)} is ₹${fmt(excessIncome)}): -₹${fmt(marginalRelief)}`
      );
    }
  }

  const normalTaxAfterRebate = Math.max(0, normalTax - rebate87A - marginalRelief);
  const taxBeforeSurcharge = normalTaxAfterRebate + specialTax;

  // 9. Surcharge
  const { surcharge } = computeSurchargeWithRelief({
    totalIncome,
    normalTaxAfterRebate,
    specialTax,
    dividendIncome,
    slabs,
    rules,
    regimeConfig,
    workings,
  });

  // 10. Health & Education Cess (4%)
  const cess = Math.round((taxBeforeSurcharge + surcharge) * rules.cessRate);
  if (cess > 0) workings.push(`Health & Education Cess @ 4%: ₹${fmt(cess)}`);

  const taxAfterCess = taxBeforeSurcharge + surcharge + cess;

  // 11. Interest (234A/B/C) & Late Fee (234F)
  const tp = returnData.taxesPaid || {};
  const tds = Number(tp.tds) || 0;
  const tcs = Number(tp.tcs) || 0;
  const advanceTax = Number(tp.advanceTax) || 0;
  const selfAssessment = Number(tp.selfAssessment) || 0;
  const totalTaxesPaid = tds + tcs + advanceTax + selfAssessment;

  const dueDate = returnData.dueDate || rules.dueDate;
  const lateMonths = monthsBetween(returnData.filingDate, dueDate);

  let lateFee234F = 0;
  if (lateMonths > 0 && totalIncome > (slabs[0]?.upto || 0)) {
    lateFee234F =
      totalIncome <= rules.feesAndInterest.lateFee234F_threshold
        ? rules.feesAndInterest.lateFee234F_low
        : rules.feesAndInterest.lateFee234F_high;
    workings.push(`Late filing fee u/s 234F: ₹${fmt(lateFee234F)}`);
  }

  const netFor234A = Math.max(0, taxAfterCess - tds - tcs - advanceTax);
  const interest234A = lateMonths > 0 ? Math.round(netFor234A * 0.01 * lateMonths) : 0;

  const assessedMinusTds = Math.max(0, taxAfterCess - tds - tcs);
  let interest234B = 0;
  if (returnData.filingDate && assessedMinusTds >= 10000 && advanceTax < assessedMinusTds * 0.9) {
    const shortfall = assessedMinusTds - advanceTax;
    const months234B = Math.max(1, lateMonths || 1);
    interest234B = Math.round(shortfall * 0.01 * months234B);
  }

  let interest234C = 0;
  const sched = tp.advanceTaxSchedule || {};
  if (assessedMinusTds >= 10000 && (sched.q1 || sched.q2 || sched.q3 || sched.q4)) {
    const cumQ1 = Number(sched.q1) || 0;
    const cumQ2 = cumQ1 + (Number(sched.q2) || 0);
    const cumQ3 = cumQ2 + (Number(sched.q3) || 0);
    const cumQ4 = cumQ3 + (Number(sched.q4) || 0);
    const s1 = Math.max(0, assessedMinusTds * 0.15 - cumQ1);
    const s2 = Math.max(0, assessedMinusTds * 0.45 - cumQ2);
    const s3 = Math.max(0, assessedMinusTds * 0.75 - cumQ3);
    const s4 = Math.max(0, assessedMinusTds - cumQ4);
    interest234C = Math.round(s1 * 0.03 + s2 * 0.03 + s3 * 0.03 + s4 * 0.01);
  }

  const totalLiability = taxAfterCess + interest234A + interest234B + interest234C + lateFee234F;
  const netPayableOrRefund = roundTo10(totalLiability - totalTaxesPaid);

  return {
    ay: rules.ay,
    regime,
    verified: rules.verified,
    basicEntitySupport: false,
    heads: {
      salary: salaryIncome,
      houseProperty: Math.round(hpIncome),
      business: businessIncome,
      capitalGains: capitalGainsTotal,
      otherSources: otherSourcesIncome,
    },
    grossTotalIncome: Math.round(grossTotalIncome),
    deductions: {
      totalAllowed: totalDeductionsAllowed,
      breakdown: dedBreakdown,
    },
    totalIncome,
    normalTax,
    specialTax,
    rebate87A,
    marginalRelief,
    surcharge,
    cess,
    interest234A,
    interest234B,
    interest234C,
    lateFee234F,
    totalLiability,
    taxesPaid: totalTaxesPaid,
    netPayableOrRefund,
    workings,
  };
}

/**
 * Computes both Old and New regimes and returns the recommended option & savings.
 */
export function compareRegimes(returnData) {
  const newResult = computeTax(returnData, 'new');
  const oldResult = computeTax(returnData, 'old');

  const recommended = newResult.totalLiability <= oldResult.totalLiability ? 'new' : 'old';
  const savings = Math.abs(oldResult.totalLiability - newResult.totalLiability);

  return {
    new: newResult,
    old: oldResult,
    recommended,
    savings,
  };
}
