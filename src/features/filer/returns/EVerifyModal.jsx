import { useState } from 'react';
import { Download, KeyRound, Landmark, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import Tabs from '../../../components/ui/Tabs';
import { useToast } from '../../../contexts/ToastContext';
import * as eriClient from '../../../services/eri/eriClient';
import * as filingService from '../../../services/filingService';
import { downloadItrVPdf } from './itrVPdf';

export default function EVerifyModal({ isOpen, onClose, ret, client, taxSummary, onVerified }) {
  const { addToast } = useToast();
  const [mode, setMode] = useState('aadhaar');
  const [loading, setLoading] = useState(false);
  const [otpSent, setOtpSent] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [evcSource, setEvcSource] = useState('Bank');
  const [evcInput, setEvcInput] = useState('');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [dscSerial, setDscSerial] = useState('DSC-CAPRICORN-9821');

  const handleSendAadhaarOtp = async () => {
    setLoading(true);
    try {
      await eriClient.sendAadhaarOtp({
        returnId: ret.id,
        pan: client?.pan,
        mobile: client?.mobile,
      });
      const mockOtp = String(Math.floor(100000 + Math.random() * 900000));
      setOtpSent(mockOtp);
      addToast({
        type: 'info',
        title: 'Aadhaar OTP Sent',
        message: `Mock OTP to ${client?.mobile || 'registered mobile'}: ${mockOtp}`,
        duration: 10000,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'ERI Error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateEvc = async () => {
    setLoading(true);
    try {
      await eriClient.generateEvc({ returnId: ret.id, pan: client?.pan, source: evcSource });
      const mockEvc = `EVC${Math.floor(100000 + Math.random() * 900000)}`;
      addToast({
        type: 'info',
        title: `EVC Generated (${evcSource})`,
        message: `Demo EVC: ${mockEvc}`,
        duration: 10000,
      });
    } catch (err) {
      addToast({ type: 'danger', title: 'ERI Error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async () => {
    setLoading(true);
    try {
      let payload;
      if (mode === 'aadhaar') {
        if (!otpInput.trim() || (otpSent && otpInput.trim() !== otpSent)) {
          throw new Error('Enter the valid Aadhaar OTP shown in the toast.');
        }
        payload = { mode: 'Aadhaar OTP', otp: otpInput };
      } else if (mode === 'evc') {
        if (!evcInput.trim()) throw new Error('Enter the EVC code.');
        payload = { mode: 'EVC', evc: evcInput, source: evcSource };
      } else if (mode === 'netbanking') {
        payload = { mode: 'Net Banking', bankName };
      } else if (mode === 'dsc') {
        payload = { mode: 'DSC', dscSerial };
      } else {
        downloadItrVPdf({ ret, client, taxSummary });
        payload = { mode: 'ITR-V by Post' };
      }

      const updated = await filingService.verifyReturn(ret.id, payload);
      addToast({
        type: 'success',
        title: mode === 'post' ? 'ITR-V Downloaded' : 'Return E-Verified',
        message: mode === 'post' ? 'Marked as physical verification pending.' : `Verified via ${updated.verificationMode}`,
      });
      onVerified?.(updated);
      onClose();
    } catch (err) {
      addToast({ type: 'danger', title: 'Verification Failed', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="E-Verify Income Tax Return"
      subtitle={`Ack: ${ret?.ackNumber || '—'} • ${client?.name || ''}`}
      size="lg"
    >
      <div className="space-y-4">
        <Tabs
          activeTab={mode}
          onChange={setMode}
          tabs={[
            { id: 'aadhaar', label: 'Aadhaar OTP' },
            { id: 'evc', label: 'EVC (Bank/Demat)' },
            { id: 'netbanking', label: 'Net Banking' },
            { id: 'dsc', label: 'DSC' },
            { id: 'post', label: 'ITR-V by Post' },
          ]}
        />

        {mode === 'aadhaar' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-md border border-border bg-bg p-3 text-xs">
              <span className="flex items-center gap-2 text-text">
                <Smartphone className="h-4 w-4 text-primary" />
                Send OTP to Aadhaar-linked mobile ({client?.mobile || 'Registered'})
              </span>
              <Button size="sm" variant="outline" loading={loading} onClick={handleSendAadhaarOtp}>
                Send Aadhaar OTP
              </Button>
            </div>
            <Input
              label="Enter 6-Digit Aadhaar OTP"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="Enter OTP from toast"
              leftIcon={<KeyRound className="h-4 w-4" />}
            />
          </div>
        )}

        {mode === 'evc' && (
          <div className="space-y-3">
            <div className="flex items-end gap-3">
              <Select
                label="EVC Source"
                value={evcSource}
                onChange={(e) => setEvcSource(e.target.value)}
                options={['Bank', 'Demat']}
              />
              <Button size="sm" variant="outline" loading={loading} onClick={handleGenerateEvc}>
                Generate EVC
              </Button>
            </div>
            <Input
              label="Enter 10-Character EVC"
              value={evcInput}
              onChange={(e) => setEvcInput(e.target.value.toUpperCase())}
              placeholder="EVC123456"
            />
          </div>
        )}

        {mode === 'netbanking' && (
          <div className="space-y-3">
            <Select
              label="Select Authorized Bank (Mock Redirect)"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              options={['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank']}
            />
            <p className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-xs text-muted">
              <Landmark className="h-4 w-4 text-primary" />
              Clicking Verify will simulate bank portal e-Filing redirect and return verification token.
            </p>
          </div>
        )}

        {mode === 'dsc' && (
          <div className="space-y-3">
            <Select
              label="Pick USB DSC Token"
              value={dscSerial}
              onChange={(e) => setDscSerial(e.target.value)}
              options={[
                { value: 'DSC-CAPRICORN-9821', label: 'Capricorn Class 3 – Rajesh Sharma (Valid 2027)' },
                { value: 'DSC-EMUDHRA-4410', label: 'eMudhra Class 3 – Authorized Signatory' },
              ]}
            />
            <p className="flex items-center gap-2 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Signs acknowledgement hash with the selected mock DSC token.
            </p>
          </div>
        )}

        {mode === 'post' && (
          <div className="space-y-2 rounded-md border border-border bg-bg p-4 text-xs text-text">
            <p className="flex items-center gap-2 font-semibold">
              <Mail className="h-4 w-4 text-primary" />
              Send Signed ITR-V to CPC Bengaluru by Speed Post
            </p>
            <p className="text-muted">
              Downloads the ITR-V PDF and marks this return as{' '}
              <strong>Physical verification pending</strong> (must reach CPC within 30 days of filing).
            </p>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} onClick={handleVerifySubmit}>
            {mode === 'post' ? (
              <>
                <Download className="h-3.5 w-3.5" />
                Download ITR-V &amp; Mark Pending
              </>
            ) : (
              'Verify Now'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
