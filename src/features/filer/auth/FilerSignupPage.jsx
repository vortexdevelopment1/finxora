import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, KeyRound, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as authService from '../../../services/authService';

function getPasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { label: 'Weak', color: 'bg-danger', width: 'w-1/4' };
  if (score === 2) return { label: 'Fair', color: 'bg-warning', width: 'w-2/4' };
  if (score === 3) return { label: 'Good', color: 'bg-info', width: 'w-3/4' };
  return { label: 'Strong', color: 'bg-success', width: 'w-full' };
}

export default function FilerSignupPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { addToast } = useToast();

  const [step, setStep] = useState('form');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    firmName: '',
    mobile: '',
    email: '',
    pan: '',
    password: '',
    referralCode: '',
    consent: false,
  });
  const [emailOtp, setEmailOtp] = useState('');
  const [mobileOtp, setMobileOtp] = useState('');

  const strength = useMemo(() => getPasswordStrength(form.password), [form.password]);

  const handleField = (key) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleStartSignup = (e) => {
    e.preventDefault();
    setError('');
    try {
      const otps = authService.startSignup(form);
      setStep('otp');
      addToast({
        type: 'info',
        title: 'Verification OTPs Sent',
        message: `Email OTP: ${otps.emailOtp} | Mobile OTP: ${otps.mobileOtp}`,
        duration: 10000,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleVerifyOtp = (e) => {
    e.preventDefault();
    setError('');
    try {
      authService.verifySignupOtp({ emailOtp, mobileOtp });
      refreshSession();
      addToast({
        type: 'success',
        title: 'Firm Created',
        message: '14-day Trial activated for your CA firm.',
      });
      navigate(ROUTES.FILER.DASHBOARD, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
      <div className="w-full max-w-lg space-y-5">
        <div className="text-center">
          <h1 className="heading-page">Create Finxora Firm Account</h1>
          <p className="mt-1 text-sm text-muted">14-day free trial • Up to 3 team members</p>
        </div>

        <Card>
          {step === 'form' ? (
            <form onSubmit={handleStartSignup} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  required
                  value={form.name}
                  onChange={handleField('name')}
                  placeholder="CA Ananya Rao"
                  leftIcon={<User className="h-4 w-4" />}
                />
                <Input
                  label="Firm Name"
                  required
                  value={form.firmName}
                  onChange={handleField('firmName')}
                  placeholder="Rao & Co. Chartered Accountants"
                  leftIcon={<Building2 className="h-4 w-4" />}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Mobile Number"
                  required
                  value={form.mobile}
                  onChange={handleField('mobile')}
                  placeholder="9876543210"
                  leftIcon={<Phone className="h-4 w-4" />}
                />
                <Input
                  label="Firm / Owner PAN"
                  required
                  value={form.pan}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, pan: e.target.value.toUpperCase() }))
                  }
                  placeholder="AABFR1234K"
                  maxLength={10}
                  leftIcon={<ShieldCheck className="h-4 w-4" />}
                  helperText="Format: AAAAA9999A"
                />
              </div>

              <Input
                label="Work Email"
                type="email"
                required
                value={form.email}
                onChange={handleField('email')}
                placeholder="ananya@raoca.in"
                leftIcon={<Mail className="h-4 w-4" />}
              />

              <Input
                label="Referral Code (Optional – 10% off first paid plan)"
                value={form.referralCode}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, referralCode: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. REF-SHARMA"
              />

              <div className="space-y-1.5">
                <Input
                  label="Password"
                  type="password"
                  required
                  value={form.password}
                  onChange={handleField('password')}
                  placeholder="Minimum 8 characters"
                  leftIcon={<Lock className="h-4 w-4" />}
                />
                {form.password && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                      <div className={`h-full transition-all ${strength.color} ${strength.width}`} />
                    </div>
                    <p className="text-[11px] text-muted">Strength: {strength.label}</p>
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2 text-xs text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.consent}
                  onChange={handleField('consent')}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  I agree to the Finxora Privacy Policy and authorize mock OTP verification for this
                  demo workspace.
                </span>
              </label>

              <Button type="submit" fullWidth>
                Continue to OTP Verification
              </Button>

              <p className="text-center text-xs text-muted">
                Already have a firm account?{' '}
                <Link to={ROUTES.FILER.LOGIN} className="font-medium text-primary hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <Input
                label="Email OTP"
                required
                value={emailOtp}
                onChange={(e) => setEmailOtp(e.target.value)}
                placeholder="6-digit Email OTP"
                leftIcon={<KeyRound className="h-4 w-4" />}
              />
              <Input
                label="Mobile OTP"
                required
                value={mobileOtp}
                onChange={(e) => setMobileOtp(e.target.value)}
                placeholder="6-digit Mobile OTP"
                leftIcon={<KeyRound className="h-4 w-4" />}
              />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('form')}>
                  Back
                </Button>
                <Button type="submit" fullWidth>
                  Verify &amp; Create Firm
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
