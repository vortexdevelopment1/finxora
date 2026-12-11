import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export const CAPITAL_GAINS_TEMPLATE_CSV =
  'assetType,ISIN,name,buyDate,sellDate,quantity,buyValue,sellValue,fmv31Jan2018,expenses\n' +
  'listed equity,INE002A01018,Reliance Industries,2017-05-10,2025-02-15,100,80000,290000,140000,500\n' +
  'equity MF,INF109K01Z48,ICICI Pru Bluechip,2024-08-01,2025-01-20,500,50000,62000,,0\n' +
  'debt MF,INF209K01XX1,ABS Debt Fund,2023-06-15,2025-02-10,1000,100000,114000,,0\n';

function monthsBetween(buyDateStr, sellDateStr) {
  const b = new Date(buyDateStr);
  const s = new Date(sellDateStr);
  if (Number.isNaN(b.getTime()) || Number.isNaN(s.getTime())) return 0;
  return (s.getFullYear() - b.getFullYear()) * 12 + (s.getMonth() - b.getMonth()) - (s.getDate() < b.getDate() ? 1 : 0);
}

/**
 * Classifies and computes gain for a single capital gains transaction row.
 */
export function computeCapitalGainsLineItem(raw) {
  const assetType = String(raw.assetType || raw['asset type'] || 'listed equity').trim().toLowerCase();
  const isin = String(raw.ISIN || raw.isin || '').trim().toUpperCase();
  const name = String(raw.name || raw.Name || '').trim();
  const buyDate = String(raw.buyDate || raw['buy date'] || '').trim();
  const sellDate = String(raw.sellDate || raw['sell date'] || '').trim();
  const quantity = Number(raw.quantity) || 0;
  const buyValue = Number(raw.buyValue ?? raw['buy value']) || 0;
  const sellValue = Number(raw.sellValue ?? raw['sell value']) || 0;
  const fmv = Number(raw.fmv31Jan2018 ?? raw['FMV on 31-Jan-2018']) || 0;
  const expenses = Number(raw.expenses) || 0;

  const holdingMonths = monthsBetween(buyDate, sellDate);
  let effectiveCost = buyValue;
  let grandfathered = false;
  let category = 'stcgOther'; // stcg111A | ltcg112A | stcgOther | ltcg112Other

  const isEquity = assetType === 'listed equity' || assetType === 'equity mf';
  const isDebtMf = assetType === 'debt mf';

  if (isEquity) {
    if (holdingMonths > 12) {
      category = 'ltcg112A';
      if (buyDate && buyDate < '2018-02-01' && fmv > 0) {
        effectiveCost = Math.max(buyValue, Math.min(fmv, sellValue));
        grandfathered = true;
      }
    } else {
      category = 'stcg111A';
    }
  } else if (isDebtMf && buyDate && buyDate >= '2023-04-01') {
    // Debt MF bought on/after 1-Apr-2023 is taxed at slab rate regardless of holding period
    category = 'stcgOther';
  } else {
    category = holdingMonths > 24 ? 'ltcg112Other' : 'stcgOther';
  }

  const gain = Math.round(sellValue - effectiveCost - expenses);

  return {
    assetType,
    isin,
    name,
    buyDate,
    sellDate,
    quantity,
    buyValue,
    sellValue,
    fmv31Jan2018: fmv,
    expenses,
    effectiveCost,
    grandfathered,
    holdingMonths,
    category,
    gain,
  };
}

export function summarizeCapitalGains(items = []) {
  const totals = {
    stcg111A: 0,
    stcgOther: 0,
    ltcg112A: 0,
    ltcg112Other: 0,
  };
  for (const item of items) {
    if (totals[item.category] !== undefined) {
      totals[item.category] += item.gain;
    }
  }
  return {
    stcg111A: Math.max(0, totals.stcg111A),
    stcgOther: Math.max(0, totals.stcgOther),
    ltcg112A: Math.max(0, totals.ltcg112A),
    ltcg112Other: Math.max(0, totals.ltcg112Other),
  };
}

export async function parseCapitalGainsFile(file) {
  let rows = [];
  if (file.name.toLowerCase().endsWith('.csv')) {
    rows = await new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (res) => resolve(res.data),
        error: reject,
      });
    });
  } else {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(sheet);
  }

  const items = rows.map(computeCapitalGainsLineItem);
  const summary = summarizeCapitalGains(items);
  return { items, summary };
}
