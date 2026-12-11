import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { ROLES } from '../constants/permissions';
import { getSession } from './authService';
import * as clientService from './clientService';
import * as filingService from './filingService';
import * as noticeService from './noticeService';
import * as returnService from './returnService';
import * as teamService from './teamService';

function getScopedReturns(filters = {}) {
  const session = getSession();
  if (!session?.tenantId) return [];

  const isStaff = session.role === ROLES.STAFF;
  const all = returnService.getReturns({
    ay: filters.ay || undefined,
    status: filters.status || undefined,
    itrForm: filters.itrForm || undefined,
    preparedBy: isStaff ? session.userId : filters.memberId || undefined,
  });

  return all.filter((r) => {
    if (filters.dateFrom && r.updatedAt < filters.dateFrom) return false;
    if (filters.dateTo && r.updatedAt.slice(0, 10) > filters.dateTo) return false;
    return true;
  });
}

export function getYearWiseFilingReport(filters = {}) {
  const returns = getScopedReturns(filters);
  const clients = clientService.getClients();
  const members = teamService.getTeamMembers();
  const cMap = Object.fromEntries(clients.map((c) => [c.id, c]));
  const mMap = Object.fromEntries(members.map((m) => [m.id, m.name]));

  const rows = returns.map((r) => {
    const sum = returnService.computeReturnTaxSummary(r);
    const active = sum?.comparison?.[sum.activeRegime] || {};
    return {
      id: r.id,
      client: cMap[r.clientId]?.name || '—',
      pan: cMap[r.clientId]?.pan || '—',
      ay: r.ay,
      itrForm: r.itrForm,
      regime: sum?.activeRegime || r.regime,
      taxableIncome: active.totalIncome || 0,
      taxLiability: active.totalLiability || 0,
      status: r.status,
      preparedBy: mMap[r.preparedBy] || '—',
    };
  });

  const totals = {
    taxableIncome: rows.reduce((s, r) => s + r.taxableIncome, 0),
    taxLiability: rows.reduce((s, r) => s + r.taxLiability, 0),
  };
  return { rows, totals };
}

export function getRefundDemandReport(filters = {}) {
  const returns = getScopedReturns(filters);
  const clients = clientService.getClients();
  const cMap = Object.fromEntries(clients.map((c) => [c.id, c]));

  const rows = returns
    .filter((r) => r.processingOutcome)
    .map((r) => ({
      id: r.id,
      client: cMap[r.clientId]?.name || '—',
      pan: cMap[r.clientId]?.pan || '—',
      ay: r.ay,
      outcome: r.processingOutcome.outcome,
      refundAmount: r.processingOutcome.refundAmount || 0,
      demandAmount: r.processingOutcome.demandAmount || 0,
    }));

  const totals = {
    refundAmount: rows.reduce((s, r) => s + r.refundAmount, 0),
    demandAmount: rows.reduce((s, r) => s + r.demandAmount, 0),
  };
  return { rows, totals };
}

export function getTeamProductivityReport(filters = {}) {
  const session = getSession();
  const isStaff = session?.role === ROLES.STAFF;
  const members = teamService
    .getTeamMembers()
    .filter((m) => !isStaff || m.id === session.userId);
  const returns = getScopedReturns(filters);

  const rows = members.map((m) => {
    const prepared = returns.filter((r) => r.preparedBy === m.id);
    const reviewed = returns.filter((r) => r.reviewedBy === m.id);
    const filed = returns.filter(
      (r) => r.preparedBy === m.id && ['Filed', 'Verified', 'Processed'].includes(r.status)
    );
    const durations = filed
      .filter((r) => r.createdAt && r.filedAt)
      .map((r) => Math.max(0, (new Date(r.filedAt).getTime() - new Date(r.createdAt).getTime()) / (24 * 60 * 60 * 1000)));
    const avgDays =
      durations.length > 0
        ? Number((durations.reduce((s, d) => s + d, 0) / durations.length).toFixed(1))
        : 0;

    return {
      id: m.id,
      member: m.name,
      role: m.role,
      prepared: prepared.length,
      reviewed: reviewed.length,
      filed: filed.length,
      avgDaysDraftToFiled: avgDays,
    };
  });

  const totals = {
    prepared: rows.reduce((s, r) => s + r.prepared, 0),
    reviewed: rows.reduce((s, r) => s + r.reviewed, 0),
    filed: rows.reduce((s, r) => s + r.filed, 0),
  };
  return { rows, totals };
}

export function getPendingVerificationReport(filters = {}) {
  const returns = getScopedReturns({ ...filters, status: 'Filed' });
  const clients = clientService.getClients();
  const cMap = Object.fromEntries(clients.map((c) => [c.id, c]));

  const rows = returns
    .map((r) => ({
      id: r.id,
      client: cMap[r.clientId]?.name || '—',
      pan: cMap[r.clientId]?.pan || '—',
      ay: r.ay,
      itrForm: r.itrForm,
      ackNumber: r.ackNumber || '—',
      daysLeft: Math.max(0, filingService.getVerificationDaysLeft(r) ?? 30),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return { rows, totals: { count: rows.length } };
}

export function getNoticesReport(filters = {}) {
  const notices = noticeService.getNotices({
    ay: filters.ay || undefined,
    assignedTo: filters.memberId || undefined,
  });
  const clients = clientService.getClients();
  const members = teamService.getTeamMembers();
  const cMap = Object.fromEntries(clients.map((c) => [c.id, c]));
  const mMap = Object.fromEntries(members.map((m) => [m.id, m.name]));

  const rows = notices.map((n) => {
    const days = noticeService.getNoticeDaysLeft(n.dueDate);
    const overdue = !['Response filed', 'Closed'].includes(n.status) && days !== null && days < 0;
    return {
      id: n.id,
      client: cMap[n.clientId]?.name || '—',
      pan: cMap[n.clientId]?.pan || '—',
      section: n.section,
      ay: n.ay,
      dueDate: n.dueDate,
      overdue: overdue ? 'Yes' : 'No',
      status: n.status,
      assignedTo: mMap[n.assignedTo] || '—',
    };
  });

  const overdueCount = rows.filter((r) => r.overdue === 'Yes').length;
  return { rows, totals: { total: rows.length, overdueCount } };
}

export function buildExportData(columns, rows) {
  return rows.map((row) => {
    const out = {};
    columns.forEach((col) => {
      out[col.label] = row[col.key] ?? '';
    });
    return out;
  });
}

export function exportReportToExcel(filename, columns, rows) {
  const data = buildExportData(columns, rows);
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, `${filename}.xlsx`);
  return data.length;
}

export function exportReportToPdf({ title, firmName, columns, rows }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 36, 30);
  doc.rect(0, 0, w, 56, 'F');
  doc.setTextColor(255, 253, 248);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`${firmName || 'Finxora'} – ${title}`, 36, 30);
  doc.setFontSize(9);
  doc.setTextColor(212, 166, 74);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 36, 45);

  autoTable(doc, {
    startY: 74,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => String(r[c.key] ?? ''))),
    theme: 'grid',
    headStyles: { fillColor: [31, 92, 74], textColor: [255, 253, 248], fontSize: 9 },
    alternateRowStyles: { fillColor: [246, 243, 236] },
    styles: { fontSize: 8.5 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`${title.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}
