import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveGeneratedPdf } from '../../../services/documentService';

const inr = (n) =>
  `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n || 0))}`;

/**
 * Generates a Ledger-themed ITR-V / Acknowledgement PDF.
 */
export function downloadItrVPdf({ ret, client, taxSummary }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 36, 30);
  doc.rect(0, 0, w, 64, 'F');
  doc.setTextColor(255, 253, 248);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('INDIAN INCOME TAX RETURN ACKNOWLEDGEMENT (ITR-V)', 36, 32);
  doc.setFontSize(9.5);
  doc.setTextColor(212, 166, 74);
  doc.text(`${ret.itrForm}  |  ${ret.ay}  |  ${ret.returnType}`, 36, 48);

  const active = taxSummary?.comparison?.[taxSummary.activeRegime] || {};
  autoTable(doc, {
    startY: 86,
    head: [['Acknowledgement Field', 'Details']],
    body: [
      ['Acknowledgement Number', ret.ackNumber || 'Pending'],
      ['Taxpayer Name', client?.name || '—'],
      ['PAN', client?.pan || '—'],
      ['Form & Assessment Year', `${ret.itrForm} (${ret.ay})`],
      ['Filing Date', ret.filedAt ? new Date(ret.filedAt).toLocaleString('en-IN') : '—'],
      ['Verification Status', ret.status === 'Verified' ? `Verified (${ret.verificationMode})` : 'Pending Verification'],
      ['Gross Total Income', inr(active.grossTotalIncome || 0)],
      ['Total Taxable Income', inr(active.totalIncome || 0)],
      ['Total Tax Liability', inr(active.totalLiability || 0)],
      ['Taxes Paid', inr(active.taxesPaid || 0)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [31, 92, 74], textColor: [255, 253, 248] },
    alternateRowStyles: { fillColor: [246, 243, 236] },
    margin: { left: 36, right: 36 },
  });

  doc.setFontSize(8.5);
  doc.setTextColor(107, 106, 98);
  doc.text('DEMO – not a government document', 36, 815);
  const filename = `ITR-V-${client?.pan || ret.id}-${ret.ay.replace(/\s+/g, '-')}.pdf`;
  if (client?.id) {
    saveGeneratedPdf({
      blob: doc.output('blob'),
      filename,
      clientId: client.id,
      ay: ret.ay,
      category: 'Acknowledgement',
    });
  }
  doc.save(filename);
}

/**
 * Generates a Ledger-themed 143(1) Intimation comparison PDF.
 */
export function downloadIntimation143Pdf({ ret, client, intimation }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 36, 30);
  doc.rect(0, 0, w, 64, 'F');
  doc.setTextColor(255, 253, 248);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('INTIMATION U/S 143(1) – CPC COMPARISON', 36, 32);
  doc.setFontSize(9.5);
  doc.setTextColor(212, 166, 74);
  doc.text(`DIN: ${intimation.din}  |  Ack: ${intimation.ackNumber || ret.ackNumber}`, 36, 48);

  autoTable(doc, {
    startY: 86,
    head: [['Head / Particular', 'As Filed', 'As Per CPC', 'Difference']],
    body: (intimation.rows || []).map((r) => [
      r.head,
      inr(r.asFiled),
      inr(r.asPerCpc),
      inr((r.asPerCpc || 0) - (r.asFiled || 0)),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [31, 92, 74], textColor: [255, 253, 248] },
    alternateRowStyles: { fillColor: [246, 243, 236] },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    margin: { left: 36, right: 36 },
  });

  doc.setFontSize(8.5);
  doc.setTextColor(107, 106, 98);
  doc.text(`DEMO – not a government document | ${client?.name || ''} (${client?.pan || ''})`, 36, 815);
  const filename = `Intimation-143-1-${client?.pan || ret.id}.pdf`;
  if (client?.id) {
    saveGeneratedPdf({
      blob: doc.output('blob'),
      filename,
      clientId: client.id,
      ay: ret.ay,
      category: 'Intimation',
    });
  }
  doc.save(filename);
}
