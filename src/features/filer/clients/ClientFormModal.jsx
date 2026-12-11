import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { usePermission } from '../../../hooks/usePermission';
import * as clientService from '../../../services/clientService';

const EMPTY_BANK = () => ({
  id: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  bank: '',
  accountNo: '',
  IFSC: '',
  type: 'Savings',
  isRefundAccount: false,
});

function getInitialForm(client, currentUserId) {
  if (!client) {
    return {
      name: '',
      pan: '',
      status: 'Individual',
      dobOrIncorporation: '',
      residentialStatus: 'Resident',
      mobile: '',
      email: '',
      address: { line1: '', city: '', state: '', pin: '' },
      aadhaarLinked: true,
      group: '',
      assignedTo: currentUserId || '',
      portalUserId: '',
      portalPassword: '',
      bankAccounts: [{ ...EMPTY_BANK(), isRefundAccount: true }],
      notes: '',
    };
  }
  return {
    name: client.name || '',
    pan: client.pan || '',
    status: client.status || 'Individual',
    dobOrIncorporation: client.dobOrIncorporation || '',
    residentialStatus: client.residentialStatus || 'Resident',
    mobile: client.mobile || '',
    email: client.email || '',
    address: {
      line1: client.address?.line1 || '',
      city: client.address?.city || '',
      state: client.address?.state || '',
      pin: client.address?.pin || '',
    },
    aadhaarLinked: client.aadhaarLinked ?? true,
    group: client.group || '',
    assignedTo: client.assignedTo || '',
    portalUserId: client.portalUserId || client.pan || '',
    portalPassword: '',
    bankAccounts:
      client.bankAccounts?.length > 0
        ? client.bankAccounts.map((b) => ({ ...b }))
        : [{ ...EMPTY_BANK(), isRefundAccount: true }],
    notes: client.notes || '',
  };
}

export default function ClientFormModal({
  isOpen,
  onClose,
  client = null,
  members = [],
  onSaved,
}) {
  const isEdit = Boolean(client);
  const { session, tenant } = useAuth();
  const { addToast } = useToast();
  const canViewCredentials = usePermission('credentials.view');

  const [form, setForm] = useState(() => getInitialForm(client, session?.userId));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [revealedPassword, setRevealedPassword] = useState('');
  const revealTimerRef = useRef(null);
  const topRef = useRef(null);

  const [consentOtpStep, setConsentOtpStep] = useState(false);
  const [consentOtp, setConsentOtp] = useState('');
  const [consentStatus, setConsentStatus] = useState(client?.eriConsent || 'Not Requested');

  useEffect(() => {
    if (isOpen) {
      setForm(getInitialForm(client, session?.userId));
      setErrors({});
      setRevealedPassword('');
      setConsentOtpStep(false);
      setConsentOtp('');
      setConsentStatus(client?.eriConsent || 'Not Requested');
    }
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [isOpen, client, session?.userId]);

  const handleRevealPassword = async () => {
    if (revealedPassword) {
      setRevealedPassword('');
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      return;
    }
    try {
      const plain = await clientService.revealPortalPassword(client.id);
      setRevealedPassword(plain);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(() => {
        setRevealedPassword('');
      }, 20000);
    } catch (err) {
      addToast({ type: 'danger', title: 'Access Denied', message: err.message });
    }
  };

  const handleRequestConsent = () => {
    try {
      const res = clientService.requestEriConsent(client.id);
      setConsentStatus('Pending');
      setConsentOtpStep(true);
      addToast({
        type: 'info',
        title: 'Taxpayer Consent OTP Sent',
        message: `Mock OTP to ${res.mobile || 'client mobile'}: ${res.otp}`,
        duration: 10000,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleVerifyConsent = () => {
    try {
      clientService.verifyEriConsent(client.id, consentOtp);
      setConsentStatus('Active');
      setConsentOtpStep(false);
      setConsentOtp('');
      addToast({ type: 'success', title: 'ERI Consent Active' });
      onSaved?.();
    } catch (err) {
      addToast({ type: 'danger', title: 'Verification Failed', message: err.message });
    }
  };

  const handleSave = async (addAnother = false) => {
    const cleanForm = {
      ...form,
      pan: form.pan.trim().toUpperCase(),
    };
    const validationErrors = clientService.validateClientData(cleanForm, {
      tenantId: tenant?.id,
      existingId: client?.id || null,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      addToast({
        type: 'danger',
        title: 'Please check form fields',
        message: Object.values(validationErrors)[0],
      });
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      if (isEdit) {
        await clientService.updateClient(client.id, cleanForm);
        addToast({ type: 'success', title: 'Client updated' });
      } else {
        await clientService.createClient(cleanForm);
        addToast({ type: 'success', title: 'Client created' });
      }
      onSaved?.();
      if (addAnother && !isEdit) {
        setForm(getInitialForm(null, session?.userId));
      } else {
        onClose();
      }
    } catch (err) {
      setErrors({ submit: err.message });
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      addToast({ type: 'danger', title: 'Cannot Save Client', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const updateBank = (idx, key, val) => {
    setForm((prev) => {
      const next = prev.bankAccounts.map((b, i) => {
        if (key === 'isRefundAccount' && val) {
          return { ...b, isRefundAccount: i === idx };
        }
        return i === idx ? { ...b, [key]: val } : b;
      });
      return { ...prev, bankAccounts: next };
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Client: ${client.name}` : 'Add New Client'}
      subtitle="All PANs are validated against entity status and checked for duplicates"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {!isEdit && (
            <Button variant="outline" loading={saving} onClick={() => handleSave(true)}>
              Save &amp; Add Another
            </Button>
          )}
          <Button loading={saving} onClick={() => handleSave(false)}>
            {isEdit ? 'Save Changes' : 'Save Client'}
          </Button>
        </>
      }
    >
      <div ref={topRef} className="space-y-6">
        {errors.submit && (
          <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
            {errors.submit}
          </div>
        )}

        {/* Section 1: Basic */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            1. Basic Details
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Client / Entity Name"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              error={errors.name}
              placeholder="Ramesh Agarwal"
            />
            <Select
              label="Entity Status"
              required
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={clientService.CLIENT_STATUSES}
            />
            <Input
              label="PAN"
              required
              maxLength={10}
              value={form.pan}
              onChange={(e) => setForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))}
              error={errors.pan}
              placeholder="ABCPA1234K"
              className="font-mono"
            />
            <Select
              label="Residential Status"
              value={form.residentialStatus}
              onChange={(e) => setForm((p) => ({ ...p, residentialStatus: e.target.value }))}
              options={clientService.RESIDENTIAL_STATUSES}
            />
            <Input
              label="DOB / Date of Incorporation"
              type="date"
              value={form.dobOrIncorporation}
              onChange={(e) => setForm((p) => ({ ...p, dobOrIncorporation: e.target.value }))}
            />
            <Input
              label="Family / Group Tag"
              value={form.group}
              onChange={(e) => setForm((p) => ({ ...p, group: e.target.value }))}
              placeholder="e.g. Agarwal Family"
            />
            <Select
              label="Assigned Team Member"
              value={form.assignedTo}
              onChange={(e) => setForm((p) => ({ ...p, assignedTo: e.target.value }))}
              options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.role})` }))}
            />
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs text-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.aadhaarLinked)}
                  onChange={(e) => setForm((p) => ({ ...p, aadhaarLinked: e.target.checked }))}
                  className="h-4 w-4 accent-primary"
                />
                <span>Aadhaar linked with PAN</span>
              </label>
            </div>
          </div>
        </section>

        {/* Section 2: Contact & Address */}
        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            2. Contact &amp; Address
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Mobile (10 digits)"
              value={form.mobile}
              onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
              error={errors.mobile}
              placeholder="9820010001"
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="client@example.in"
            />
            <Input
              label="Address Line"
              value={form.address.line1}
              onChange={(e) =>
                setForm((p) => ({ ...p, address: { ...p.address, line1: e.target.value } }))
              }
              placeholder="12 MG Road"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="State"
                value={form.address.state}
                onChange={(e) =>
                  setForm((p) => ({ ...p, address: { ...p.address, state: e.target.value } }))
                }
                placeholder="Maharashtra"
              />
              <Input
                label="PIN Code"
                maxLength={6}
                value={form.address.pin}
                onChange={(e) =>
                  setForm((p) => ({ ...p, address: { ...p.address, pin: e.target.value } }))
                }
                error={errors.pin}
                placeholder="400001"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Portal Credentials & ERI Consent */}
        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            3. Income Tax Portal Credentials &amp; ERI Consent
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Portal User ID"
              value={form.portalUserId}
              onChange={(e) => setForm((p) => ({ ...p, portalUserId: e.target.value.toUpperCase() }))}
              placeholder="Defaults to PAN"
            />
            <Input
              label={isEdit ? 'Update Portal Password (leave blank to keep)' : 'Portal Password'}
              type="password"
              value={form.portalPassword}
              onChange={(e) => setForm((p) => ({ ...p, portalPassword: e.target.value }))}
              placeholder="Stored encrypted (AES-GCM)"
            />
          </div>

          {isEdit && client.hasPortalPassword && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-bg px-3 py-2 text-xs">
              <div>
                <span className="text-muted">Stored Password: </span>
                <span className="font-mono font-medium text-text">
                  {revealedPassword || client.portalPasswordMasked}
                </span>
                {revealedPassword && (
                  <span className="ml-2 text-[11px] text-warning">(Auto-hides in 20s)</span>
                )}
              </div>
              {canViewCredentials && (
                <Button size="sm" variant="outline" onClick={handleRevealPassword}>
                  {revealedPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {revealedPassword ? 'Hide' : 'Reveal'}
                </Button>
              )}
            </div>
          )}

          {isEdit && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-bg px-3 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>
                  ERI Taxpayer Consent: <strong>{consentStatus}</strong>
                </span>
              </div>
              {consentStatus !== 'Active' && !consentOtpStep && (
                <Button size="sm" variant="secondary" onClick={handleRequestConsent}>
                  Request taxpayer consent
                </Button>
              )}
              {consentOtpStep && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={consentOtp}
                    onChange={(e) => setConsentOtp(e.target.value)}
                    placeholder="Enter OTP"
                    className="h-8 w-28 rounded border border-border bg-surface px-2 font-mono text-xs"
                  />
                  <Button size="sm" onClick={handleVerifyConsent}>
                    Verify OTP
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 4: Bank Accounts */}
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              4. Bank Accounts
            </h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setForm((p) => ({ ...p, bankAccounts: [...p.bankAccounts, EMPTY_BANK()] }))
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add Bank
            </Button>
          </div>
          <div className="space-y-3">
            {form.bankAccounts.map((bank, idx) => (
              <div
                key={bank.id}
                className="grid grid-cols-1 gap-2 rounded-md border border-border bg-bg/50 p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <Input
                    label="Bank Name"
                    value={bank.bank}
                    onChange={(e) => updateBank(idx, 'bank', e.target.value)}
                    placeholder="HDFC Bank"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Account No"
                    value={bank.accountNo}
                    onChange={(e) => updateBank(idx, 'accountNo', e.target.value)}
                    placeholder="501002931001"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="IFSC"
                    value={bank.IFSC}
                    onChange={(e) => updateBank(idx, 'IFSC', e.target.value.toUpperCase())}
                    error={errors[`bank_${idx}_ifsc`]}
                    placeholder="HDFC0000240"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-2 pb-2">
                  <label className="flex items-center gap-1.5 text-xs text-text cursor-pointer">
                    <input
                      type="radio"
                      name="refundAccount"
                      checked={Boolean(bank.isRefundAccount)}
                      onChange={() => updateBank(idx, 'isRefundAccount', true)}
                      className="accent-primary"
                    />
                    <span>Refund</span>
                  </label>
                </div>
                <div className="sm:col-span-1 flex justify-end pb-1">
                  {form.bankAccounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          bankAccounts: p.bankAccounts.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove bank account"
                      className="rounded p-1.5 text-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Notes */}
        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">5. Notes</h3>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Internal notes for preparers and reviewers..."
            className="w-full rounded-md border border-border bg-surface p-2.5 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </section>
      </div>
    </Modal>
  );
}
