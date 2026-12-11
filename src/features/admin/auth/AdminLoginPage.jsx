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

const ADMIN_DEMO_ACCOUNTS = [
  { id: 'usr_enreta_admin', label: 'Super Admin' },
  { id: 'usr_enreta_ops', label: 'Ops Manager' },
  { id: 'usr_enreta_sales_mgr', label: 'Sales Manager' },
  { id: 'usr_enreta_support_agent', label: 'Support Agent' },
  { id: 'usr_enreta_finance', label: 'Finance' },
  { id: 'usr_enreta_tax', label: 'Tax Content' },
  { id: 'usr_enreta_devops', label: 'DevOps' },
  { id: 'usr_enreta_cs', label: 'Onboarding' },
];

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [twoFA, setTwoFA] = useState(null);
  const [otp, setOtp] = useState('');

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = authService.login({ identifier: email, password, portal: 'admin' });
      if (res.requires2FA) {
        setTwoFA({ userId: res.userId });
        addToast({
          type: 'info',
          title: 'Admin 2FA Required',
          message: `Demo OTP: ${res.otp}`,
          duration: 8000,
        });
        return;
      }
      refreshSession();
      navigate(ROUTES.ADMIN.DASHBOARD, { replace: true });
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
      navigate(ROUTES.ADMIN.DASHBOARD, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDemoLogin = (acc) => {
    authService.quickDemoLogin(acc.id);
    refreshSession();
    addToast({ type: 'success', title: `Signed in as ${acc.label}` });
    navigate(ROUTES.ADMIN.DASHBOARD, { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar text-accent">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="heading-page">Enreta Super Admin</h1>
          <p className="mt-1 text-sm text-muted">Internal Platform Administration</p>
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
                label="Admin Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@enreta.in"
                leftIcon={<Mail className="h-4 w-4" />}
              />

              <Input
                label="Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                leftIcon={<Lock className="h-4 w-4" />}
              />

              <Button type="submit" fullWidth>
                Sign In to Admin Portal
              </Button>

              <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                <Link to={ROUTES.FILER.LOGIN} className="text-muted hover:text-text">
                  ← Filer Portal Login
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerify2FA} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <Input
                label="Super Admin 2FA OTP"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter OTP from toast"
                leftIcon={<KeyRound className="h-4 w-4" />}
              />
              <Button type="submit" fullWidth>
                Verify &amp; Enter Admin
              </Button>
            </form>
          )}
        </Card>

        <Card title="Demo Accounts" subtitle="One-click internal staff sign-in (Password: Demo@123)">
          <div className="grid grid-cols-2 gap-2">
            {ADMIN_DEMO_ACCOUNTS.map((acc) => (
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
