import * as pdfjsLib from 'pdfjs-dist';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
}

function matchString(text, regex) {
  const m = text.match(regex);
  return m?.[1]?.trim() || '';
}

function matchNumber(text, regex) {
  const m = text.match(regex);
  if (!m?.[1]) return null;
  const cleaned = m[1].replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Pure regex parser for Form 16 Part B extracted text.
 */
export function parseForm16Text(text = '') {
  const raw = String(text || '');

  const employerName = matchString(raw, /Name of Employer:\s*([^\n\r]+)/i);
  const employerTan = matchString(raw, /TAN of Deductor:\s*([A-Z]{4}[0-9]{5}[A-Z])/i).toUpperCase();
  const employeePan = matchString(raw, /PAN of Employee:\s*([A-Z]{5}[0-9]{4}[A-Z])/i).toUpperCase();

  const grossSalary = matchNumber(raw, /Gross Salary u\/s 17\(1\):\s*([0-9,]+(?:\.\d+)?)/i);
  const perquisites = matchNumber(raw, /Value of Perquisites u\/s 17\(2\):\s*([0-9,]+(?:\.\d+)?)/i);
  const exemptAllowances = matchNumber(raw, /Allowances Exempt u\/s 10:\s*([0-9,]+(?:\.\d+)?)/i);
  const standardDeduction = matchNumber(raw, /Standard Deduction u\/s 16\(ia\):\s*([0-9,]+(?:\.\d+)?)/i);
  const professionalTax = matchNumber(raw, /Professional Tax u\/s 16\(iii\):\s*([0-9,]+(?:\.\d+)?)/i);
  const c80C = matchNumber(raw, /Deduction u\/s 80C:\s*([0-9,]+(?:\.\d+)?)/i);
  const ccd1B = matchNumber(raw, /Deduction u\/s 80CCD\(1B\):\s*([0-9,]+(?:\.\d+)?)/i);
  const d80D = matchNumber(raw, /Deduction u\/s 80D:\s*([0-9,]+(?:\.\d+)?)/i);
  const totalTds = matchNumber(raw, /Total Tax Deducted at Source \(TDS\):\s*([0-9,]+(?:\.\d+)?)/i);

  const fields = [
    { key: 'employerName', label: 'Employer Name', value: employerName, isNumeric: false },
    { key: 'employerTan', label: 'Employer TAN', value: employerTan, isNumeric: false },
    { key: 'employeePan', label: 'Employee PAN', value: employeePan, isNumeric: false },
    { key: 'grossSalary', label: 'Gross Salary 17(1)', value: grossSalary ?? 0, found: grossSalary !== null, path: 'salary.gross' },
    { key: 'perquisites', label: 'Perquisites 17(2)', value: perquisites ?? 0, found: perquisites !== null, path: 'salary.perquisites' },
    { key: 'exemptAllowances', label: 'Exempt Allowances u/s 10', value: exemptAllowances ?? 0, found: exemptAllowances !== null, path: 'salary.exemptAllowances' },
    { key: 'standardDeduction', label: 'Standard Deduction', value: standardDeduction ?? 0, found: standardDeduction !== null },
    { key: 'professionalTax', label: 'Professional Tax', value: professionalTax ?? 0, found: professionalTax !== null, path: 'salary.professionalTax' },
    { key: 'c80C', label: 'Deduction 80C', value: c80C ?? 0, found: c80C !== null, path: 'deductions.c80C' },
    { key: 'ccd1B', label: 'Deduction 80CCD(1B)', value: ccd1B ?? 0, found: ccd1B !== null, path: 'deductions.ccd1B' },
    { key: 'd80D', label: 'Deduction 80D', value: d80D ?? 0, found: d80D !== null, path: 'deductions.d80D_self' },
    { key: 'totalTds', label: 'Total TDS', value: totalTds ?? 0, found: totalTds !== null, path: 'taxesPaid.tds' },
  ].map((f) => ({
    ...f,
    confidence: f.found !== undefined ? (f.found ? 'Found' : 'Not found') : f.value ? 'Found' : 'Not found',
  }));

  return {
    employerName,
    employerTan,
    employeePan,
    fields,
  };
}

export async function extractForm16FromPdf(blobOrFile) {
  const buffer = await blobOrFile.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    fullText += `${content.items.map((it) => it.str).join(' ')}\n`;
  }
  return parseForm16Text(fullText);
}
