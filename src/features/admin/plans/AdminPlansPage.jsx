import { useMemo, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Select from '../../../components/ui/Select';
import Table from '../../../components/ui/Table';
import { useToast } from '../../../contexts/ToastContext';
import * as adminBillingService from '../../../services/admin/adminBillingService';
import { getAllPlans } from '../../../services/plans';

export default function AdminPlansPage() {
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);

  const [editPlan, setEditPlan] = useState(null);
  const [priceYearly, setPriceYearly] = useState(0);
  const [memberLimit, setMemberLimit] = useState(1);

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    type: 'percent',
    value: 20,
    maxUses: 50,
  });

  const plans = useMemo(() => Object.values(getAllPlans()), [tick]);
  const coupons = useMemo(() => adminBillingService.getAdminCoupons(), [tick]);

  const handleSavePlan = (e) => {
    e.preventDefault();
    try {
      adminBillingService.updateAdminPlan(editPlan.name, {
        priceYearly: Number(priceYearly) || 0,
        memberLimit: Number(memberLimit) || 1,
      });
      setEditPlan(null);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `Updated ${editPlan.name} plan` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleCreateCoupon = (e) => {
    e.preventDefault();
    try {
      const res = adminBillingService.createAdminCoupon(couponForm);
      setCouponOpen(false);
      setCouponForm({ code: '', type: 'percent', value: 20, maxUses: 50 });
      setTick((t) => t + 1);
      addToast({
        type: res.pendingApproval ? 'info' : 'success',
        title: res.pendingApproval
          ? 'Coupon > 30% sent for Approval'
          : `Coupon ${res.coupon.code} created`,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans & Coupons"
        subtitle="Configure platform pricing tiers, limits, and promotional coupons"
        actions={
          <AdminCan module="Coupons" action="Create">
            <Button size="sm" onClick={() => setCouponOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Coupon
            </Button>
          </AdminCan>
        }
      />

      <Card title="Subscription Plans" noPadding>
        <Table
          columns={[
            { key: 'name', label: 'Plan' },
            {
              key: 'priceYearly',
              label: 'Yearly Price',
              align: 'right',
              render: (p) => (p.priceYearly === 0 ? 'Free' : <Amount value={p.priceYearly} />),
            },
            { key: 'memberLimit', label: 'Members', align: 'right' },
            {
              key: 'clientLimit',
              label: 'Clients',
              align: 'right',
              render: (p) => (p.clientLimit === Infinity ? 'Unlimited' : p.clientLimit),
            },
            {
              key: 'actions',
              label: 'Edit',
              align: 'right',
              render: (p) => (
                <AdminCan module="Plans & Pricing" action="Edit">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditPlan(p);
                      setPriceYearly(p.priceYearly);
                      setMemberLimit(p.memberLimit);
                    }}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                </AdminCan>
              ),
            },
          ]}
          data={plans}
        />
      </Card>

      <Card title="Coupons" noPadding>
        <Table
          columns={[
            { key: 'code', label: 'Code', render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
            {
              key: 'value',
              label: 'Discount',
              render: (c) => (c.type === 'percent' ? `${c.value}%` : `₹${c.value}`),
            },
            { key: 'validTo', label: 'Valid Until', render: (c) => <span className="font-mono text-xs">{c.validTo}</span> },
            {
              key: 'usedCount',
              label: 'Uses',
              render: (c) => `${c.stats?.timesUsed ?? c.usedCount}/${c.maxUses}`,
            },
            {
              key: 'revenueDiscounted',
              label: 'Discounted',
              align: 'right',
              render: (c) => <Amount value={c.stats?.revenueDiscounted || 0} />,
            },
            {
              key: 'lastUsedAt',
              label: 'Last Used',
              render: (c) => (
                <span className="font-mono text-xs text-muted">
                  {c.stats?.lastUsedAt ? c.stats.lastUsedAt.slice(0, 10) : '—'}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (c) =>
                c.pendingApproval ? (
                  <span className="rounded-full bg-warning/12 px-2 py-0.5 text-xs text-warning">Pending Approval</span>
                ) : c.active === false ? (
                  <span className="rounded-full bg-danger/12 px-2 py-0.5 text-xs text-danger">Inactive</span>
                ) : (
                  <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs text-success">Active</span>
                ),
            },
          ]}
          data={coupons}
        />
      </Card>

      <Modal isOpen={Boolean(editPlan)} onClose={() => setEditPlan(null)} title={`Edit Plan: ${editPlan?.name}`} size="sm">
        <form onSubmit={handleSavePlan} className="space-y-3 text-xs">
          <Input
            label="Yearly Price (₹)"
            type="number"
            value={priceYearly}
            onChange={(e) => setPriceYearly(e.target.value)}
          />
          <Input
            label="Member Limit"
            type="number"
            value={memberLimit}
            onChange={(e) => setMemberLimit(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditPlan(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Plan</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={couponOpen} onClose={() => setCouponOpen(false)} title="Create Coupon" size="sm">
        <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
          <Input
            label="Coupon Code"
            required
            value={couponForm.code}
            onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
            placeholder="FESTIVE35"
          />
          <div className="grid grid-cols-2 gap-2">
            <Select
              label="Type"
              value={couponForm.type}
              onChange={(e) => setCouponForm((p) => ({ ...p, type: e.target.value }))}
              options={['percent', 'flat']}
            />
            <Input
              label="Value (% or ₹)"
              type="number"
              value={couponForm.value}
              onChange={(e) => setCouponForm((p) => ({ ...p, value: e.target.value }))}
            />
          </div>
          <Input
            label="Max Uses"
            type="number"
            value={couponForm.maxUses}
            onChange={(e) => setCouponForm((p) => ({ ...p, maxUses: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCouponOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Coupon</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
