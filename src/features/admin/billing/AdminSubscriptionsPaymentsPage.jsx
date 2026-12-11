import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, RotateCcw } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import Tabs from '../../../components/ui/Tabs';
import { useToast } from '../../../contexts/ToastContext';
import * as adminBillingService from '../../../services/admin/adminBillingService';
import { downloadGstInvoicePdf } from '../../filer/billing/gstInvoicePdf';

export default function AdminSubscriptionsPaymentsPage() {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [tick, setTick] = useState(0);

  const orders = useMemo(() => {
    const all = adminBillingService.getAllOrdersAndInvoices();
    if (activeTab === 'failed') {
      return all.filter((o) => o.status === 'Failed');
    }
    return statusFilter ? all.filter((o) => o.status === statusFilter) : all;
  }, [activeTab, statusFilter, tick]);

  const handleExportExcel = () => {
    const rows = orders.map((o) => ({
      OrderId: o.id,
      Firm: o.buyerDetails?.firmName || o.tenantId,
      Plan: o.targetPlanName,
      Type: o.actionType,
      AmountINR: o.pricing?.total || 0,
      Status: o.status,
      InvoiceNo: o.invoice?.invoiceNumber || '',
      CreatedAt: o.createdAt?.slice(0, 10) || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payments');
    XLSX.writeFile(wb, `finxora-payments-${activeTab}.xlsx`);
    addToast({ type: 'success', title: `Exported ${rows.length} rows to Excel` });
  };

  const handleRefund = (order) => {
    try {
      const res = adminBillingService.issueRefund(order.id, 'Customer refund requested via Admin');
      setTick((t) => t + 1);
      addToast({
        type: res.pendingApproval ? 'info' : 'success',
        title: res.pendingApproval ? 'Refund Sent for Approval' : 'Refund Issued',
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscriptions, Payments & GST Invoices"
        subtitle="Platform-wide payment orders, GST invoices, and refund approvals"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'all' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded border border-border bg-surface px-2.5 text-xs"
              >
                <option value="">All Statuses</option>
                {['Paid', 'Failed', 'Created', 'Refunded'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
            <Button size="sm" variant="outline" onClick={handleExportExcel}>
              <Download className="h-3.5 w-3.5" />
              Export Excel
            </Button>
          </div>
        }
      />

      <Tabs
        tabs={[
          { id: 'all', label: 'All Orders' },
          { id: 'failed', label: 'Failed Payments' },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      <Card noPadding>
        <Table
          columns={[
            {
              key: 'firm',
              label: 'CA Firm',
              render: (o) => o.buyerDetails?.firmName || o.tenantId,
            },
            { key: 'targetPlanName', label: 'Plan' },
            { key: 'actionType', label: 'Type' },
            {
              key: 'total',
              label: 'Amount',
              align: 'right',
              render: (o) => <Amount value={o.pricing?.total || 0} />,
            },
            {
              key: 'status',
              label: 'Status',
              render: (o) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    o.status === 'Paid'
                      ? 'bg-success/12 text-success'
                      : o.status === 'Failed'
                        ? 'bg-danger/12 text-danger'
                        : 'bg-warning/12 text-warning'
                  }`}
                >
                  {o.status}
                </span>
              ),
            },
            {
              key: 'invoice',
              label: 'Invoice',
              render: (o) =>
                o.invoice ? (
                  <Button size="sm" variant="ghost" onClick={() => downloadGstInvoicePdf(o.invoice)}>
                    <Download className="h-3.5 w-3.5" />
                    {o.invoice.invoiceNumber}
                  </Button>
                ) : (
                  '—'
                ),
            },
            {
              key: 'actions',
              label: 'Refund',
              align: 'right',
              render: (o) =>
                o.status === 'Paid' ? (
                  <AdminCan module="Subscriptions & Payments" action="Approve">
                    <Button size="sm" variant="ghost" onClick={() => handleRefund(o)}>
                      <RotateCcw className="h-3.5 w-3.5 text-warning" />
                      Refund
                    </Button>
                  </AdminCan>
                ) : null,
            },
          ]}
          data={orders}
          emptyMessage="No payment orders recorded yet."
        />
      </Card>
    </div>
  );
}
