import { useMemo, useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import AdminCan from '../../../components/common/AdminCan';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import Tabs from '../../../components/ui/Tabs';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as taxConfigService from '../../../services/admin/taxConfigService';

function formatSlabs(slabs = []) {
  return slabs.map((s, idx) => {
    const prev = idx === 0 ? 0 : slabs[idx - 1].upto;
    const label = s.upto === Infinity ? `Above ₹${(prev / 100000).toFixed(1)}L` : `₹${(prev / 100000).toFixed(1)}L – ₹${(s.upto / 100000).toFixed(1)}L`;
    return { label, rate: `${(s.rate * 100).toFixed(0)}%` };
  });
}

export default function AdminTaxConfigPage() {
  const { session } = useAuth();
  const { addToast } = useToast();
  const [selectedAy, setSelectedAy] = useState('AY 2026-27');
  const [tick, setTick] = useState(0);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [reason, setReason] = useState('');

  const state = useMemo(() => taxConfigService.getTaxConfigState(), [tick]);
  const bundle = useMemo(() => taxConfigService.getTaxRuleBundle(selectedAy), [selectedAy, tick]);
  const rule = bundle?.rule;

  const canVerifyRole =
    (session?.adminRoles || []).includes('role_super_admin') ||
    (session?.adminRoles || []).includes('role_tax_content') ||
    session?.role === 'Super Admin';

  const handleMarkVerified = (e) => {
    e.preventDefault();
    try {
      taxConfigService.markYearVerified(selectedAy, reason);
      setVerifyOpen(false);
      setReason('');
      setTick((t) => t + 1);
      addToast({ type: 'success', title: `${selectedAy} marked as verified` });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleToggleYear = (ay) => {
    try {
      taxConfigService.toggleYearFilingEnabled(ay);
      setTick((t) => t + 1);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleToggleForm = (form) => {
    try {
      taxConfigService.toggleFormFilingEnabled(form);
      setTick((t) => t + 1);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tax Configuration & Filing Controls"
        subtitle="Read-only viewer of taxEngine rules, verification sign-off, and enabled AY/ITR forms"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Enable Years for New Filings">
          <div className="flex flex-wrap gap-3">
            {taxConfigService.TAX_RULE_YEARS.map((ay) => {
              const enabled = state.enabledYears[ay] !== false;
              return (
                <label
                  key={ay}
                  className="flex cursor-pointer items-center gap-2 rounded border border-border bg-bg px-3 py-2 text-xs font-medium"
                >
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => handleToggleYear(ay)}
                  />
                  <span>{ay}</span>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Disabled years are hidden from Filer header AY selector and Start Return; existing returns stay viewable.
          </p>
        </Card>

        <Card title="Enable ITR Forms for New Filings">
          <div className="flex flex-wrap gap-2.5">
            {taxConfigService.ITR_FORMS.map((form) => {
              const enabled = state.enabledForms[form] !== false;
              return (
                <label
                  key={form}
                  className="flex cursor-pointer items-center gap-2 rounded border border-border bg-bg px-2.5 py-1.5 text-xs font-medium"
                >
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => handleToggleForm(form)}
                  />
                  <span className="font-mono">{form}</span>
                </label>
              );
            })}
          </div>
        </Card>
      </div>

      <Tabs
        tabs={taxConfigService.TAX_RULE_YEARS.map((ay) => ({ id: ay, label: ay }))}
        activeTab={selectedAy}
        onChange={setSelectedAy}
      />

      {rule && (
        <Card
          title={`${selectedAy} (${rule.fy}) Rules`}
          actions={
            <div className="flex items-center gap-2">
              {bundle.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2.5 py-1 text-xs font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified ({bundle.verifiedBy})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning/12 px-2.5 py-1 text-xs font-medium text-warning">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Pending Verification
                </span>
              )}
              {!bundle.verified && canVerifyRole && (
                <AdminCan module="Tax Configuration" action="Approve">
                  <Button size="sm" onClick={() => setVerifyOpen(true)}>
                    Mark Verified
                  </Button>
                </AdminCan>
              )}
            </div>
          }
        >
          <div className="grid gap-4 text-xs md:grid-cols-2">
            <div className="rounded border border-border bg-bg p-3">
              <div className="mb-2 font-semibold text-text">New Regime Slabs</div>
              <div className="space-y-1">
                {formatSlabs(rule.newRegime?.slabs).map((s) => (
                  <div key={s.label} className="flex justify-between">
                    <span className="text-muted">{s.label}</span>
                    <span className="font-mono font-semibold">{s.rate}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 border-t border-border pt-2 text-[11px] text-muted">
                Std Deduction: <Amount value={rule.newRegime?.standardDeduction || 0} /> • 87A Max Rebate:{' '}
                <Amount value={rule.newRegime?.rebate87A?.maxRebate || 0} /> (up to{' '}
                <Amount value={rule.newRegime?.rebate87A?.incomeLimit || 0} />)
              </div>
            </div>

            <div className="rounded border border-border bg-bg p-3">
              <div className="mb-2 font-semibold text-text">Old Regime Slabs (&lt;60 yrs)</div>
              <div className="space-y-1">
                {formatSlabs(rule.oldRegime?.slabsBelow60).map((s) => (
                  <div key={s.label} className="flex justify-between">
                    <span className="text-muted">{s.label}</span>
                    <span className="font-mono font-semibold">{s.rate}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 border-t border-border pt-2 text-[11px] text-muted">
                Std Deduction: <Amount value={rule.oldRegime?.standardDeduction || 0} /> • 87A Max Rebate:{' '}
                <Amount value={rule.oldRegime?.rebate87A?.maxRebate || 0} /> (up to{' '}
                <Amount value={rule.oldRegime?.rebate87A?.incomeLimit || 0} />)
              </div>
            </div>

            <div className="rounded border border-border bg-bg p-3">
              <div className="mb-2 font-semibold text-text">Capital Gains & Cess</div>
              <div className="space-y-1 text-muted">
                <div>STCG 111A: {((rule.capitalGains?.stcg111A || 0) * 100).toFixed(1)}%</div>
                <div>
                  LTCG 112A: {((rule.capitalGains?.ltcg112A || 0) * 100).toFixed(1)}% above{' '}
                  <Amount value={rule.capitalGains?.ltcg112AExemption || 0} />
                </div>
                <div>Other LTCG: {((rule.capitalGains?.ltcgOther || 0) * 100).toFixed(1)}%</div>
                <div>Health & Education Cess: {((rule.cessRate || 0.04) * 100).toFixed(0)}%</div>
              </div>
            </div>

            <div className="rounded border border-border bg-bg p-3">
              <div className="mb-2 font-semibold text-text">Deduction Limits (Old Regime)</div>
              <div className="grid grid-cols-2 gap-1 text-muted">
                <div>80C Max: <Amount value={rule.deductionLimits?.c80C || 0} /></div>
                <div>80CCD(1B): <Amount value={rule.deductionLimits?.ccd1B || 0} /></div>
                <div>80D Self: <Amount value={rule.deductionLimits?.d80D_self || 0} /></div>
                <div>80TTA / 80TTB: <Amount value={rule.deductionLimits?.tta80 || 0} /> / <Amount value={rule.deductionLimits?.ttb80 || 0} /></div>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Modal isOpen={verifyOpen} onClose={() => setVerifyOpen(false)} title={`Verify ${selectedAy} Rules`} size="sm">
        <form onSubmit={handleMarkVerified} className="space-y-3 text-xs">
          <Input
            label="Finance Act / Circular Reference (Required)"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Verified against Finance Act 2025 Gazette"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setVerifyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Verification</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
