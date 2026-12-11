import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import Table from '../../../components/ui/Table';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as billingService from '../../../services/billingService';
import { getAllPlans } from '../../../services/plans';
import CheckoutModal from './CheckoutModal';
import { downloadGstInvoicePdf } from './gstInvoicePdf';

function UsageBar({ label, used, limitText, pct }) {
  return (
    <div className="space-y-1 text-xs">
      <div className="flex justify-between">
        <span className="font-medium text-text">{label}</span>
        <span className="font-mono text-muted">
          {used} / {limitText}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-border">
        <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

export default function BillingPage() {
  const { refreshSession } = useAuth();
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [checkout, setCheckout] = useState({ open: false, planName: '', actionType: 'upgrade' });

  const tenant = useMemo(() => billingService.getActiveTenant(), [tick]);
  const sub = useMemo(() => billingService.getSubscriptionState(tenant), [tenant]);
  const usage = useMemo(() => (tenant ? billingService.getTenantUsage(tenant.id) : null), [tenant, tick]);
  const invoices = useMemo(() => billingService.getBillingInvoices(tenant?.id), [tenant?.id, tick]);
  const plans = useMemo(() => Object.values(getAllPlans()), []);

  if (!tenant || !usage) return null;

  const storageMb = Math.round(usage.storageBytes / (1024 * 1024));
  const storageLimitGb = Math.round(usage.storageLimitBytes / (1024 * 1024 * 1024));
  const planOrder = ['Trial', 'Solo', 'Professional', 'Enterprise'];
  const currentRank = planOrder.indexOf(tenant.plan);

  const openCheckout = (planName, actionType) => {
    if (actionType === 'downgrade') {
      try {
        billingService.calculateCheckoutPrice({ tenant, targetPlanName: planName, actionType: 'downgrade' });
      } catch (err) {
        addToast({ type: 'danger', title: 'Downgrade Blocked', message: err.message });
        return;
      }
    }
    setCheckout({ open: true, planName, actionType });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & Billing"
        subtitle={`${tenant.firmName} • ${tenant.plan} Plan (${sub.mode})`}
        actions={
          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(tenant.autoRenew)}
                onChange={(e) => {
                  billingService.toggleAutoRenew(e.target.checked);
                  setTick((t) => t + 1);
                  refreshSession();
                }}
                className="accent-primary"
              />
              <span>UPI AutoPay Auto-Renew</span>
            </label>
          </div>
        }
      />

      {/* Current Plan & Referral */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Current Subscription" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div>
              <span className="text-muted block">Plan</span>
              <span className="text-sm font-bold text-primary">{tenant.plan}</span>
            </div>
            <div>
              <span className="text-muted block">Status</span>
              <span className="font-semibold text-text">{sub.mode}</span>
            </div>
            <div>
              <span className="text-muted block">Expires On</span>
              <span className="font-mono text-text">
                {sub.expiresAt ? new Date(sub.expiresAt).toLocaleDateString('en-IN') : '—'}
              </span>
            </div>
            <div>
              <span className="text-muted block">Days Remaining</span>
              <span className={`font-mono font-bold ${sub.daysLeft <= 7 ? 'text-danger' : 'text-text'}`}>
                {sub.daysLeft} days
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <UsageBar
              label="Team Members"
              used={usage.membersCount}
              limitText={String(usage.memberLimit)}
              pct={(usage.membersCount / Math.max(1, usage.memberLimit)) * 100}
            />
            <UsageBar
              label="Clients"
              used={usage.clientsCount}
              limitText={usage.clientLimit === Infinity ? 'Unlimited' : String(usage.clientLimit)}
              pct={usage.clientLimit === Infinity ? 10 : (usage.clientsCount / Math.max(1, usage.clientLimit)) * 100}
            />
            <UsageBar
              label="Document Storage"
              used={`${storageMb} MB`}
              limitText={`${storageLimitGb} GB`}
              pct={(usage.storageBytes / Math.max(1, usage.storageLimitBytes)) * 100}
            />
            <UsageBar
              label="Returns Filed (Current AY)"
              used={usage.returnsCount}
              limitText="Unlimited"
              pct={15}
            />
          </div>
        </Card>

        <Card title="Firm Referral Code" subtitle="Referees get 10% off; you earn +30 days">
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-md border border-border bg-bg p-3">
              <span className="font-mono text-sm font-bold text-primary">{tenant.referralCode}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(tenant.referralCode);
                  addToast({ type: 'info', title: 'Referral code copied' });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
            <p className="text-muted">
              Share this code with partner CA firms during signup.
            </p>
          </div>
        </Card>
      </div>

      {/* Plan Comparison */}
      <Card title="Available Plans (All include Unlimited Returns • +18% GST)">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => {
            const rank = planOrder.indexOf(p.name);
            const isCurrent = p.name === tenant.plan;
            return (
              <div
                key={p.name}
                className={`flex flex-col justify-between rounded-lg border p-4 text-xs ${
                  isCurrent ? 'border-primary bg-primary-soft/25' : 'border-border bg-bg/40'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-text">{p.name}</span>
                    {isCurrent && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-lg font-bold text-text">
                    {p.priceYearly === 0 ? 'Free' : <Amount value={p.priceYearly} />}
                    {p.priceYearly > 0 && <span className="text-[11px] font-normal text-muted"> /yr</span>}
                  </p>
                  <ul className="space-y-1 text-muted pt-2 border-t border-border">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-primary" /> {p.memberLimit} team members
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-primary" />{' '}
                      {p.clientLimit === Infinity ? 'Unlimited' : p.clientLimit} clients
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-primary" />{' '}
                      {p.features?.bulkFiling ? 'Bulk ERI Filing' : 'Single Filing only'}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-primary" />{' '}
                      {p.features?.whatsapp ? 'WhatsApp + Email' : 'Email only'}
                    </li>
                  </ul>
                </div>

                <div className="mt-4 pt-3 border-t border-border">
                  {p.name === 'Trial' ? (
                    <Button size="sm" variant="outline" fullWidth disabled>
                      14-Day Trial
                    </Button>
                  ) : isCurrent ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      fullWidth
                      onClick={() => openCheckout(p.name, 'renewal')}
                    >
                      Renew (+365d)
                    </Button>
                  ) : rank > currentRank ? (
                    <Button size="sm" fullWidth onClick={() => openCheckout(p.name, 'upgrade')}>
                      Upgrade
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      fullWidth
                      onClick={() => openCheckout(p.name, 'downgrade')}
                    >
                      Downgrade
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Billing History */}
      <Card title="Billing History & GST Invoices" noPadding>
        <Table
          columns={[
            {
              key: 'invoiceNumber',
              label: 'Invoice No',
              render: (inv) => <span className="font-mono text-xs font-medium">{inv.invoiceNumber}</span>,
            },
            {
              key: 'date',
              label: 'Date',
              render: (inv) => (
                <span className="font-mono text-xs text-muted">
                  {new Date(inv.date).toLocaleDateString('en-IN')}
                </span>
              ),
            },
            { key: 'planName', label: 'Plan' },
            {
              key: 'total',
              label: 'Total (Incl. GST)',
              align: 'right',
              render: (inv) => <Amount value={inv.pricing?.total || 0} />,
            },
            { key: 'paymentMethod', label: 'Method' },
            {
              key: 'download',
              label: 'Invoice PDF',
              align: 'right',
              render: (inv) => (
                <Button size="sm" variant="ghost" onClick={() => downloadGstInvoicePdf(inv)}>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </Button>
              ),
            },
          ]}
          data={invoices}
          emptyMessage="No invoices generated yet."
        />
      </Card>

      <CheckoutModal
        isOpen={checkout.open}
        onClose={() => setCheckout({ open: false, planName: '', actionType: 'upgrade' })}
        tenant={tenant}
        targetPlanName={checkout.planName}
        actionType={checkout.actionType}
        onSuccess={() => {
          setTick((t) => t + 1);
          refreshSession();
        }}
      />
    </div>
  );
}
