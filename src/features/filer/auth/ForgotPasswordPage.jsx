import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, Mail } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as authService from '../../../services/authService';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [step, setStep] = useState('request');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const handleRequestOtp = (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = authService.requestPasswordReset(identifier, 'filer');
      setStep('reset');
      addToast({
        type: 'info',
        title: 'Password Reset OTP',
        message: `Demo OTP: ${res.otp}`,
        duration: 8000,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReset = (e) => {
    e.preventDefault();
    setError('');
    try {
      authService.resetPassword({ otp, newPassword });
      addToast({
        type: 'success',
        title: 'Password Updated',
        message: 'You can now sign in with your new password.',
      });
      navigate(ROUTES.FILER.LOGIN);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <h1 className="heading-page">Reset Password</h1>
          <p className="mt-1 text-sm text-muted">Recover access to your Filer Portal account</p>
        </div>

        <Card>
          {step === 'request' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <Input
                label="Registered Email or Mobile"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="rajesh@sharmaca.in"
                leftIcon={<Mail className="h-4 w-4" />}
              />
              <Button type="submit" fullWidth>
                Send Reset OTP
              </Button>
              <p className="text-center text-xs">
                <Link to={ROUTES.FILER.LOGIN} className="text-primary hover:underline">
                  Back to Login
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              {error && (
                <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <Input
                label="Verification OTP"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit OTP"
                leftIcon={<KeyRound className="h-4 w-4" />}
              />
              <Input
                label="New Password"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                leftIcon={<Lock className="h-4 w-4" />}
              />
              <Button type="submit" fullWidth>
                Reset Password
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
