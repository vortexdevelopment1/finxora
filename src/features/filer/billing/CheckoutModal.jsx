import { useMemo, useState } from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import { BILLING_CONFIG } from '../../../constants/billingConfig';
import { useToast } from '../../../contexts/ToastContext';
import * as billingService from '../../../services/billingService';
import * as mockGateway from '../../../services/payments/mockGateway';

const INDIAN_STATES = [
  'Maharashtra',
  'Delhi',
  'Karnataka',
  'Gujarat',
  'Tamil Nadu',
  'Telangana',
  'Rajasthan',
  'West Bengal',
];

export default function CheckoutModal({
  isOpen,
  onClose,
  tenant,
  targetPlanName,
  actionType = 'upgrade',
  onSuccess,
}) {
  const { addToast } = useToast();
  const [step, setStep] = useState(1); // 1: Billing+Coupon, 2: Mock Payment Gateway
  const [firmName, setFirmName] = useState(tenant?.firmName || '');
  const [address, setAddress] = useState(tenant?.address || '');
  const [state, setState] = useState(tenant?.state || BILLING_CONFIG.state);
  const [gstin, setGstin] = useState(tenant?.gstin || '');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponError, setCouponError] = useState('');

  const [method, setMethod] = useState('UPI');
  const [cardLast4, setCardLast4] = useState('');
  const [outcome, setOutcome] = useState('Success');
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);

  const pricing = useMemo(() => {
    if (!tenant || !targetPlanName) return null;
    try {
      return billingService.calculateCheckoutPrice({
        tenant,
        targetPlanName,
        actionType,
        couponCode: appliedCoupon,
        buyerState: state,
      });
    } catch {
      return null;
    }
  }, [tenant, targetPlanName, actionType, appliedCoupon, state]);

  const handleApplyCoupon = () => {
    setCouponError('');
    const res = billingService.validateCoupon(couponCode, targetPlanName, tenant.id);
    if (!res.valid) {
      setCouponError(res.error);
      setAppliedCoupon('');
    } else {
      setAppliedCoupon(res.coupon.code);
      addToast({ type: 'success', title: `Coupon ${res.coupon.code} applied` });
    }
  };

  const handleProceedToPay = () => {
    const gstinErr = billingService.validateGstin(gstin);
    if (gstinErr) {
      setPaymentError(gstinErr);
      return;
    }
    setPaymentError('');
    try {
      const ord = mockGateway.createOrder({
        tenantId: tenant.id,
        targetPlanName,
        actionType,
        couponCode: appliedCoupon,
        buyerDetails: { firmName, address, state, gstin },
      });
      setActiveOrder(ord);
      setStep(2);
    } catch (err) {
      setPaymentError(err.message);
    }
  };

  const handlePayNow = async () => {
    if (!activeOrder) return;
    setPaying(true);
    setPaymentError('');
    try {
      const res = await mockGateway.processMockPayment({
        orderId: activeOrder.id,
        method,
        last4: method === 'Card' ? cardLast4.slice(-4) : '',
        outcome,
      });
      if (res.order?.status === 'Failed') {
        setPaymentError('Payment declined by mock bank gateway. Order remains unpaid.');
        return;
      }
      addToast({
        type: 'success',
        title: 'Payment Successful',
        message: `Invoice ${res.invoice?.invoiceNumber} generated.`,
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setPaymentError(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !paying && onClose()}
      title={`${actionType === 'renewal' ? 'Renew' : actionType === 'downgrade' ? 'Downgrade' : 'Upgrade'} to ${targetPlanName}`}
      subtitle="Mock Checkout & GST Invoice"
      size="lg"
    >
      {step === 1 ? (
        <div className="space-y-4 text-xs">
          {paymentError && (
            <div className="rounded border border-danger/40 bg-danger/10 p-2.5 text-danger">
              {paymentError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Firm Legal Name"
              required
              value={firmName}
              onChange={(e) => setFirmName(e.target.value)}
            />
            <Select
              label="Billing State (GST Supply)"
              value={state}
              onChange={(e) => setState(e.target.value)}
              options={INDIAN_STATES}
            />
            <Input
              label="Billing Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Input
              label="Buyer GSTIN (Optional)"
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27AAAAA0000A1Z5"
              className="font-mono"
            />
          </div>

          <div className="flex items-end gap-2">
            <Input
              label="Coupon Code (Try FINX20 or CA500)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              error={couponError}
              placeholder="FINX20"
            />
            <Button size="sm" variant="outline" onClick={handleApplyCoupon}>
              Apply
            </Button>
          </div>

          {pricing && (
            <div className="space-y-1.5 rounded-md border border-border bg-bg p-3">
              <div className="flex justify-between">
                <span className="text-muted">Base / Pro-rata Amount</span>
                <Amount value={pricing.baseAmount} />
              </div>
              {pricing.couponDiscount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon ({pricing.appliedCoupon})</span>
                  <span>
                    -<Amount value={pricing.couponDiscount} className="text-success" />
                  </span>
                </div>
              )}
              {pricing.referralDiscount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Referral Discount (10%)</span>
                  <span>
                    -<Amount value={pricing.referralDiscount} className="text-success" />
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 font-medium">
                <span>Taxable Value</span>
                <Amount value={pricing.taxableValue} />
              </div>
              {pricing.isSameState ? (
                <>
                  <div className="flex justify-between text-muted">
                    <span>CGST (9%)</span>
                    <Amount value={pricing.cgst} />
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>SGST (9%)</span>
                    <Amount value={pricing.sgst} />
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-muted">
                  <span>IGST (18%)</span>
                  <Amount value={pricing.igst} />
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold">
                <span>Total Payable</span>
                <Amount value={pricing.total} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleProceedToPay}>Proceed to Pay</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary-soft px-3 py-2">
            <span className="flex items-center gap-2 font-semibold text-primary">
              <ShieldCheck className="h-4 w-4" />
              Finxora Mock Payment Gateway
            </span>
            <Amount value={activeOrder?.pricing?.total || 0} className="text-sm font-bold" />
          </div>

          {paymentError && (
            <div className="rounded border border-danger/40 bg-danger/10 p-2.5 text-danger">
              {paymentError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Payment Method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              options={['UPI', 'Card', 'Net Banking', 'Wallet']}
            />
            <Select
              label="Demo Outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              options={[
                { value: 'Success', label: 'Success (Instant)' },
                { value: 'Failure', label: 'Failure (Declined)' },
                { value: 'Pending', label: 'Pending (Resolves in 10s)' },
              ]}
            />
          </div>

          {method === 'Card' && (
            <Input
              label="Card Last 4 Digits (Full card numbers are never stored)"
              maxLength={4}
              value={cardLast4}
              onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
              placeholder="4242"
              leftIcon={<CreditCard className="h-4 w-4" />}
            />
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={paying} onClick={() => setStep(1)}>
              Back
            </Button>
            <Button loading={paying} onClick={handlePayNow}>
              {paymentError ? 'Retry Payment' : 'Pay Now'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
