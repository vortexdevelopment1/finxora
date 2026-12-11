import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as authService from '../../../services/authService';

const DEMO_ACCOUNTS = [
  { id: 'usr_sharma_owner', label: 'Owner', firm: 'Sharma & Associates', target: ROUTES.FILER.DASHBOARD },
  { id: 'usr_sharma_reviewer', label: 'Reviewer', firm: 'Sharma & Associates', target: ROUTES.FILER.DASHBOARD },
  { id: 'usr_sharma_staff', label: 'Staff', firm: 'Sharma & Associates', target: ROUTES.FILER.DASHBOARD },
  { id: 'usr_enreta_admin', label: 'Super Admin', firm: 'Enreta Services', target: ROUTES.ADMIN.DASHBOARD },
];

export default function FilerLoginPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { addToast } = useToast();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [twoFA, setTwoFA] = useState(null);
  const [otp, setOtp] = useState('');

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = authService.login({ identifier, password, portal: 'filer' });
      if (res.requires2FA) {
        setTwoFA({ userId: res.userId });
        addToast({
          type: 'info',
          title: '2FA Verification Required',
          message: `Demo OTP: ${res.otp}`,
          duration: 8000,
        });
        return;
      }
      refreshSession();
      navigate(ROUTES.FILER.DASHBOARD, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleVerify2FA = (e) => {
    e.preventDefault();
    setError('');
    try {
      authService.verifyLogin2FA({ userId: twoFA.userId, otp });
      refreshSession();
      navigate(ROUTES.FILER.DASHBOARD, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDemoLogin = (acc) => {
    try {
      authService.quickDemoLogin(acc.id);
      refreshSession();
      addToast({
        type: 'success',
        title: `Signed in as ${acc.label}`,
        message: acc.firm,
      });
      navigate(acc.target, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-inverse">
            F
          </div>
          <h1 className="heading-page">Sign in to Finxora</h1>
          <p className="mt-1 text-sm text-muted">CA Firm &amp; Tax Professional Portal</p>
        </div>

        <Card>
          {!twoFA ? (
            <form onSubmit={handleLogin} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}

              <Input
                label="Email or Mobile"
                name="identifier"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="rajesh@sharmaca.in or 9876543210"
                leftIcon={<Mail className="h-4 w-4" />}
              />

              <Input
                label="Password"
                name="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                leftIcon={<Lock className="h-4 w-4" />}
              />

              <div className="flex items-center justify-between text-xs">
                <Link to={ROUTES.FILER.FORGOT_PASSWORD} className="font-medium text-primary hover:underline">
                  Forgot password?
                </Link>
                <Link to={ROUTES.ADMIN.LOGIN} className="text-muted hover:text-text">
                  Super Admin Login →
                </Link>
              </div>

              <Button type="submit" fullWidth>
                Sign In
              </Button>

              <p className="text-center text-xs text-muted">
                New CA firm?{' '}
                <Link to={ROUTES.FILER.REGISTER} className="font-medium text-primary hover:underline">
                  Start 14-day free trial
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerify2FA} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <ShieldCheck className="h-4 w-4" />
                <span>Two-Factor Authentication (Owner)</span>
              </div>
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <Input
                label="6-Digit Verification OTP"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter OTP from toast"
                leftIcon={<KeyRound className="h-4 w-4" />}
                helperText="Check the notification toast for your Demo OTP."
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setTwoFA(null);
                    setOtp('');
                    setError('');
                  }}
                >
                  Back
                </Button>
                <Button type="submit" fullWidth>
                  Verify &amp; Continue
                </Button>
              </div>
            </form>
          )}
        </Card>

        {/* Demo Accounts Panel */}
        <Card title="Demo Accounts" subtitle="One-click sign in (Password: Demo@123)">
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <Button
                key={acc.id}
                variant="outline"
                size="sm"
                fullWidth
                onClick={() => handleDemoLogin(acc)}
              >
                {acc.label}
              </Button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
