import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveGeneratedPdf } from '../../../services/documentService';

const inr = (n) =>
  `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n || 0))}`;

/**
 * Exports a Ledger-themed Tax Computation PDF comparing Old and New Regimes.
 */
export function downloadComputationPdf({
  firmName = 'Finxora Practice',
  clientId = null,
  clientName = '',
  clientPan = '',
  ay,
  comparison,
  isDraft = false,
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Ledger header banner (#14241E)
  doc.setFillColor(20, 36, 30);
  doc.rect(0, 0, pageWidth, 68, 'F');

  // Logo placeholder box (#1F5C4A)
  doc.setFillColor(31, 92, 74);
  doc.roundedRect(36, 16, 34, 34, 4, 4, 'F');
  doc.setTextColor(255, 253, 248);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('F', 48, 39);

  // Firm name & document title
  doc.setFontSize(14);
  doc.text(firmName, 82, 31);
  doc.setFontSize(9.5);
  doc.setTextColor(212, 166, 74); // Ledger accent
  doc.text(`Income Tax Computation Statement  |  ${ay}`, 82, 47);

  // Optional Client metadata
  let startY = 88;
  doc.setTextColor(28, 31, 29);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  if (clientName || clientPan) {
    doc.text(
      `Taxpayer: ${clientName || '—'}    |    PAN: ${clientPan ? clientPan.toUpperCase() : '—'}`,
      36,
      startY
    );
    startY += 18;
  }

  // Recommendation summary bar (#E4EEE9)
  doc.setFillColor(228, 238, 233);
  doc.roundedRect(36, startY, pageWidth - 72, 26, 4, 4, 'F');
  doc.setTextColor(31, 92, 74);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const recLabel = comparison.recommended === 'new' ? 'New Regime' : 'Old Regime';
  doc.text(
    `Recommended: ${recLabel}  (Saves ${inr(comparison.savings)})`,
    48,
    startY + 17
  );

  // Side-by-side comparison table
  const n = comparison.new;
  const o = comparison.old;

  autoTable(doc, {
    startY: startY + 38,
    head: [['Particulars', 'New Regime', 'Old Regime']],
    body: [
      ['Salary Income', inr(n.heads.salary), inr(o.heads.salary)],
      ['House Property', inr(n.heads.houseProperty), inr(o.heads.houseProperty)],
      ['Business / Profession', inr(n.heads.business), inr(o.heads.business)],
      ['Capital Gains', inr(n.heads.capitalGains), inr(o.heads.capitalGains)],
      ['Other Sources', inr(n.heads.otherSources), inr(o.heads.otherSources)],
      ['Gross Total Income', inr(n.grossTotalIncome), inr(o.grossTotalIncome)],
      ['Chapter VI-A Deductions', inr(n.deductions.totalAllowed), inr(o.deductions.totalAllowed)],
      ['Total Taxable Income (288A)', inr(n.totalIncome), inr(o.totalIncome)],
      ['Normal + Special Tax', inr(n.normalTax + n.specialTax), inr(o.normalTax + o.specialTax)],
      ['Rebate 87A & Marginal Relief', `-${inr(n.rebate87A + n.marginalRelief)}`, `-${inr(o.rebate87A + o.marginalRelief)}`],
      ['Surcharge', inr(n.surcharge), inr(o.surcharge)],
      ['Health & Education Cess (4%)', inr(n.cess), inr(o.cess)],
      ['Interest (234A/B/C) & Fee (234F)', inr(n.interest234A + n.interest234B + n.interest234C + n.lateFee234F), inr(o.interest234A + o.interest234B + o.interest234C + o.lateFee234F)],
      ['Total Tax Liability', inr(n.totalLiability), inr(o.totalLiability)],
      ['Taxes Paid (TDS/TCS/Adv)', inr(n.taxesPaid), inr(o.taxesPaid)],
      ['Net Payable / (Refund)', inr(n.netPayableOrRefund), inr(o.netPayableOrRefund)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [31, 92, 74], textColor: [255, 253, 248], fontSize: 9.5 },
    bodyStyles: { textColor: [28, 31, 29], fontSize: 9 },
    alternateRowStyles: { fillColor: [246, 243, 236] },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    margin: { left: 36, right: 36 },
  });

  // Workings section
  const activeWorkings = comparison[comparison.recommended].workings || [];
  let y = doc.lastAutoTable.finalY + 22;
  if (y > 720) {
    doc.addPage();
    y = 40;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 92, 74);
  doc.text(`Calculation Workings (${recLabel})`, 36, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(28, 31, 29);
  for (const line of activeWorkings) {
    if (y > 780) {
      doc.addPage();
      y = 40;
    }
    doc.text(`• ${line}`, 42, y, { maxWidth: pageWidth - 84 });
    y += 13;
  }

  // Footer & optional DRAFT watermark on every page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    if (isDraft) {
      doc.setFontSize(34);
      doc.setTextColor(220, 215, 205);
      doc.text('DRAFT - for client review', 90, 440, { angle: 35 });
    }
    doc.setFontSize(8);
    doc.setTextColor(107, 106, 98);
    doc.text('Computed by Finxora – for review purposes', 36, 818);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 82, 818);
  }

  const filename = `finxora-tax-computation-${ay.replace(/\s+/g, '-')}.pdf`;
  if (clientId) {
    saveGeneratedPdf({
      blob: doc.output('blob'),
      filename,
      clientId,
      ay,
      category: 'Computation',
    });
  }
  doc.save(filename);
}
