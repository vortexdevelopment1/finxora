import * as auditService from '../auditService';
import * as db from '../db';
import * as eriClient from '../eri/eriClient';
import * as returnService from '../returnService';

function getByPath(obj, path) {
  return path.split('.').reduce((acc, k) => (acc !== undefined && acc !== null ? acc[k] : undefined), obj);
}

function setByPath(obj, path, value) {
  const keys = path.split('.');
  const copy = structuredClone(obj);
  let cur = copy;
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
  return copy;
}

export function buildDiffPreview(returnData, candidateFields) {
  return candidateFields.map((item) => {
    const currentValue = getByPath(returnData, item.path) ?? 0;
    return {
      path: item.path,
      label: item.label,
      currentValue,
      importedValue: item.value,
      checked: currentValue === 0 || currentValue === '' || currentValue === undefined,
    };
  });
}

/**
 * Applies ONLY explicitly ticked diff rows to a cloned returnModel object.
 * Unticked fields are never overwritten.
 */
export function applySelectedDiffs(returnData, diffs) {
  let next = structuredClone(returnData);
  for (const row of diffs) {
    if (row.checked) {
      next = setByPath(next, row.path, row.importedValue);
    }
  }
  return next;
}

export async function fetchPortalSourceDiffs(source, ret, client) {
  const params = { returnId: ret.id, pan: client.pan, ay: ret.ay };

  if (source === 'prefill') {
    const p = await eriClient.getPrefill(params);
    return {
      raw: p,
      diffs: buildDiffPreview(ret.data, [
        { path: 'salary.gross', label: 'Gross Salary', value: p.salaryGross },
        { path: 'otherSources.savingsInterest', label: 'Savings Interest', value: p.savingsInterest },
        { path: 'otherSources.fdInterest', label: 'FD Interest', value: p.fdInterest },
        { path: 'otherSources.dividend', label: 'Dividend Income', value: p.dividend },
        { path: 'taxesPaid.tds', label: 'Total TDS', value: p.tds },
        { path: 'taxesPaid.advanceTax', label: 'Advance Tax', value: p.advanceTax },
      ]),
    };
  }

  if (source === 'ais') {
    const ais = await eriClient.getAIS(params);
    const salTotal = (ais.salary || []).reduce((s, x) => s + x.amount, 0);
    const tdsTotal = (ais.tdsEntries || []).reduce((s, x) => s + x.amount, 0);
    return {
      raw: ais,
      diffs: buildDiffPreview(ret.data, [
        { path: 'salary.gross', label: 'AIS Salary', value: salTotal },
        { path: 'otherSources.savingsInterest', label: 'AIS Savings Interest', value: ais.savingsInterest },
        { path: 'otherSources.fdInterest', label: 'AIS FD Interest', value: ais.fdInterest },
        { path: 'otherSources.dividend', label: 'AIS Dividend', value: ais.dividend },
        { path: 'taxesPaid.tds', label: 'AIS TDS', value: tdsTotal },
      ]),
    };
  }

  if (source === 'tis') {
    const tis = await eriClient.getTIS(params);
    const findCat = (name) => tis.categories.find((c) => c.category === name)?.derivedValue || 0;
    return {
      raw: tis,
      diffs: buildDiffPreview(ret.data, [
        { path: 'salary.gross', label: 'TIS Salary', value: findCat('Salary') },
        { path: 'otherSources.savingsInterest', label: 'TIS Savings Interest', value: findCat('Interest from Savings') },
        { path: 'otherSources.fdInterest', label: 'TIS FD Interest', value: findCat('Interest from Deposit') },
        { path: 'otherSources.dividend', label: 'TIS Dividend', value: findCat('Dividend') },
      ]),
    };
  }

  if (source === '26as') {
    const f26as = await eriClient.get26AS(params);
    return {
      raw: f26as,
      diffs: buildDiffPreview(ret.data, [
        { path: 'taxesPaid.tds', label: '26AS Total TDS', value: f26as.totalTds },
        { path: 'taxesPaid.advanceTax', label: '26AS Advance Tax', value: f26as.totalAdvanceTax },
      ]),
    };
  }

  throw new Error(`Unsupported portal source: ${source}`);
}

export function getPreviousYearDiffs(ret, prevReturnData) {
  return buildDiffPreview(ret.data, [
    { path: 'taxpayer.age', label: 'Taxpayer Age', value: prevReturnData.taxpayer?.age || 35 },
    {
      path: 'taxpayer.residentialStatus',
      label: 'Residential Status',
      value: prevReturnData.taxpayer?.residentialStatus || 'Resident',
    },
    {
      path: 'houseProperty',
      label: 'House Property Schedules',
      value: prevReturnData.houseProperty || ret.data.houseProperty,
    },
  ]);
}

export function recordImportMetadata(returnId, { sourceKey, sourceLabel, portalCachePatch = {}, extraPatch = {} }) {
  const ret = returnService.getReturnById(returnId);
  if (!ret) return null;

  const now = new Date().toISOString();
  const nextImports = {
    ...(ret.imports || {}),
    [sourceKey]: now,
  };
  const nextPortalData = {
    ...(ret.portalData || {}),
    ...portalCachePatch,
  };

  const updated = db.update('returns', returnId, {
    imports: nextImports,
    portalData: nextPortalData,
    ...extraPatch,
    statusHistory: [
      ...(ret.statusHistory || []),
      { status: ret.status, by: 'Import', at: now, note: `Imported ${sourceLabel}` },
    ],
  });

  auditService.log('return_data_import', `Imported ${sourceLabel} into return ${returnId}`);
  return updated;
}
