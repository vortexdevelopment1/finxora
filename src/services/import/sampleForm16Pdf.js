import { jsPDF } from 'jspdf';

/**
 * Generates a realistic Form 16 Part B PDF matching our regex parser layout.
 */
export function generateSampleForm16Blob({
  employerName = 'Apex Technologies Pvt Ltd',
  employerTan = 'MUMA12345B',
  employeePan = 'ABCPA1101A',
  employeeName = 'Ramesh Agarwal',
  ay = 'AY 2025-26',
  grossSalary = 1450000,
  perquisites = 25000,
  exemptAllowances = 60000,
  standardDeduction = 75000,
  professionalTax = 2400,
  c80C = 150000,
  ccd1B = 50000,
  d80D = 25000,
  totalTds = 118500,
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`FORM NO. 16 - PART B (${ay})`, 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = [
    `Name of Employer: ${employerName}`,
    `TAN of Deductor: ${employerTan}`,
    `Name of Employee: ${employeeName}`,
    `PAN of Employee: ${employeePan}`,
    `1. Gross Salary u/s 17(1): ${grossSalary}`,
    `2. Value of Perquisites u/s 17(2): ${perquisites}`,
    `3. Allowances Exempt u/s 10: ${exemptAllowances}`,
    `4. Standard Deduction u/s 16(ia): ${standardDeduction}`,
    `5. Professional Tax u/s 16(iii): ${professionalTax}`,
    `6. Deduction u/s 80C: ${c80C}`,
    `7. Deduction u/s 80CCD(1B): ${ccd1B}`,
    `8. Deduction u/s 80D: ${d80D}`,
    `9. Total Tax Deducted at Source (TDS): ${totalTds}`,
  ];

  let y = 78;
  for (const line of lines) {
    doc.text(line, 40, y);
    y += 22;
  }

  return doc.output('blob');
}
