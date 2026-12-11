import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { getPlatformSettings } from '../services/admin/platformSettingsService';
import * as authService from '../services/authService';
import * as billingService from '../services/billingService';
import * as notificationService from '../services/notificationService';
import { resetDemoData } from '../services/seed';
import { useToast } from './ToastContext';

export function getConfiguredSessionTimeouts() {
  const timeoutMins = getPlatformSettings().sessionTimeoutMinutes || 30;
  const logoutMs = timeoutMins * 60 * 1000;
  const warningMs = Math.max(0.5, timeoutMins - 2) * 60 * 1000;
  return { timeoutMins, warningMs, logoutMs };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { addToast } = useToast();
  const [session, setSession] = useState(() => authService.getSession());
  const [tenant, setTenant] = useState(() => authService.getActiveTenant());
  const [showInactivityWarning, setShowInactivityWarning] = useState(false);

  const warnTimerRef = useRef(null);
  const logoutTimerRef = useRef(null);

  const refreshSession = useCallback(() => {
    setSession(authService.getSession());
    setTenant(authService.getActiveTenant());
  }, []);

  const clearInactivityTimers = useCallback(() => {
    if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
  }, []);

  const logout = useCallback(() => {
    clearInactivityTimers();
    setShowInactivityWarning(false);
    authService.logout();
    setSession(null);
    setTenant(null);
  }, [clearInactivityTimers]);

  const logoutAllDevices = useCallback(() => {
    clearInactivityTimers();
    setShowInactivityWarning(false);
    authService.logoutAllDevices();
    setSession(null);
    setTenant(null);
    addToast({
      type: 'info',
      title: 'Signed out everywhere',
      message: 'All active session tokens have been invalidated.',
    });
  }, [addToast, clearInactivityTimers]);

  const resetDemo = useCallback(() => {
    clearInactivityTimers();
    setShowInactivityWarning(false);
    resetDemoData();
    setSession(null);
    setTenant(null);
    addToast({
      type: 'success',
      title: 'Demo data reset',
      message: 'All tenants, users, and audit logs restored to defaults.',
    });
  }, [addToast, clearInactivityTimers]);

  const resetActivityTimers = useCallback(() => {
    clearInactivityTimers();
    if (!session) return;

    const { timeoutMins, warningMs, logoutMs } = getConfiguredSessionTimeouts();

    warnTimerRef.current = setTimeout(() => {
      setShowInactivityWarning(true);
    }, warningMs);

    logoutTimerRef.current = setTimeout(() => {
      setShowInactivityWarning(false);
      authService.logout();
      setSession(null);
      setTenant(null);
      addToast({
        type: 'warning',
        title: 'Session expired',
        message: `Logged out after ${timeoutMins} minutes of inactivity.`,
      });
    }, logoutMs);
  }, [addToast, clearInactivityTimers, session]);

  useEffect(() => {
    if (!session) {
      clearInactivityTimers();
      return;
    }

    resetActivityTimers();
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    const handleActivity = () => {
      if (!showInactivityWarning) {
        resetActivityTimers();
      }
    };

    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      clearInactivityTimers();
    };
  }, [session, showInactivityWarning, resetActivityTimers, clearInactivityTimers]);

  // Reminder job on load and every 5 minutes
  useEffect(() => {
    if (!session || session.portal !== 'filer') return;
    notificationService.runReminderJob();
    billingService.runSubscriptionReminders();
    const timer = setInterval(() => {
      notificationService.runReminderJob();
      billingService.runSubscriptionReminders();
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [session]);

  return (
    <AuthContext.Provider
      value={{
        session,
        tenant,
        isAuthenticated: Boolean(session),
        refreshSession,
        logout,
        logoutAllDevices,
        resetDemo,
      }}
    >
      {children}

      <Modal
        isOpen={showInactivityWarning}
        onClose={() => {
          setShowInactivityWarning(false);
          resetActivityTimers();
        }}
        title="Session Expiring Soon"
        subtitle="Inactivity timeout warning"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={logout}>
              Sign Out Now
            </Button>
            <Button
              onClick={() => {
                setShowInactivityWarning(false);
                resetActivityTimers();
              }}
            >
              Stay Signed In
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">
          You have been inactive for 28 minutes. Your session will automatically log out in 2
          minutes for security.
        </p>
      </Modal>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
