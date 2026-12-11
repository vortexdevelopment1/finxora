export const RECONCILIATION_TOLERANCE = 100;

/**
 * Compares AIS & 26AS figures against returnModel values with a ₹100 tolerance.
 */
export function computeReconciliation(returnData = {}, portalData = {}, explanations = {}) {
  const ais = portalData.ais || {};
  const f26as = portalData.f26as || {};

  const aisSalary = (ais.salary || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const aisTds = (ais.tdsEntries || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);

  const categories = [
    {
      key: 'salary',
      label: 'Salary Income',
      path: 'salary.gross',
      aisValue: aisSalary,
      as26Value: (f26as.tdsByDeductor || []).find((d) => d.section === '192')?.amountCredited || 0,
      returnValue: Number(returnData.salary?.gross) || 0,
    },
    {
      key: 'savingsInterest',
      label: 'Savings Interest',
      path: 'otherSources.savingsInterest',
      aisValue: Number(ais.savingsInterest) || 0,
      as26Value: 0,
      returnValue: Number(returnData.otherSources?.savingsInterest) || 0,
    },
    {
      key: 'fdInterest',
      label: 'FD / Deposit Interest',
      path: 'otherSources.fdInterest',
      aisValue: Number(ais.fdInterest) || 0,
      as26Value: (f26as.tdsByDeductor || []).find((d) => d.section === '194A')?.amountCredited || 0,
      returnValue: Number(returnData.otherSources?.fdInterest) || 0,
    },
    {
      key: 'dividend',
      label: 'Dividend Income',
      path: 'otherSources.dividend',
      aisValue: Number(ais.dividend) || 0,
      as26Value: 0,
      returnValue: Number(returnData.otherSources?.dividend) || 0,
    },
    {
      key: 'tds',
      label: 'Total TDS Claimed',
      path: 'taxesPaid.tds',
      aisValue: aisTds,
      as26Value: Number(f26as.totalTds) || 0,
      returnValue: Number(returnData.taxesPaid?.tds) || 0,
    },
  ];

  const rows = categories.map((c) => {
    const referenceValue = c.key === 'tds' ? (c.as26Value || c.aisValue) : c.aisValue;
    const difference = c.returnValue - referenceValue;
    const explanation = explanations[c.key] || '';

    let status = 'Matched';
    if (referenceValue === 0 && c.returnValue === 0) {
      status = 'Matched';
    } else if (Math.abs(difference) <= RECONCILIATION_TOLERANCE) {
      status = 'Matched';
    } else if (difference < 0) {
      status = 'Under-reported';
    } else {
      status = 'Over-reported';
    }

    const isUnexplainedMismatch = status !== 'Matched' && !explanation.trim();

    return {
      ...c,
      referenceValue,
      difference,
      status,
      explanation,
      isUnexplainedMismatch,
    };
  });

  const unexplainedCount = rows.filter((r) => r.isUnexplainedMismatch).length;
  const deductorTds = f26as.tdsByDeductor || [];

  return {
    rows,
    unexplainedCount,
    deductorTds,
  };
}
