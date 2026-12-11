import { ROLES } from '../constants/permissions';
import * as auditService from './auditService';
import { captureSignupLead } from './crm/leadService';
import * as db from './db';
import { getPlanLimits } from './plans';
import { ensureSeeded } from './seed';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function buildSessionPayload(user, tenant) {
  return {
    userId: user.id,
    tenantId: user.tenantId,
    firmName: tenant?.firmName || 'Enreta Services',
    portal: user.portal,
    name: user.name,
    email: user.email,
    role: user.role,
    adminRoles: user.adminRoles || [],
    tokenVersion: user.tokenVersion || 1,
    issuedAt: new Date().toISOString(),
  };
}

export function getSession() {
  ensureSeeded();
  const session = db.get('session', null);
  if (!session) return null;

  const users = db.get('users', []);
  const user = users.find((u) => u.id === session.userId);
  if (!user || user.status === 'Deactivated' || (user.tokenVersion || 1) !== session.tokenVersion) {
    db.remove('session');
    return null;
  }

  if (user.tenantId) {
    const tenant = db.get('tenants', []).find((t) => t.id === user.tenantId);
    if (tenant?.suspended) {
      db.remove('session');
      return null;
    }
    if (tenant?.status === 'Closed') {
      const expired =
        tenant.exportExpiresAt && new Date(tenant.exportExpiresAt).getTime() < Date.now();
      if (expired || user.role !== ROLES.OWNER) {
        db.remove('session');
        return null;
      }
    }
  }

  return session;
}

export function getActiveTenant() {
  const session = getSession();
  if (!session?.tenantId) return null;
  const tenants = db.get('tenants', []);
  return tenants.find((t) => t.id === session.tenantId) || null;
}

export function login({ identifier, password, portal = 'filer' }) {
  ensureSeeded();
  const cleanId = String(identifier || '').trim().toLowerCase();
  const users = db.get('users', []);

  const user = users.find(
    (u) =>
      u.portal === portal &&
      (u.email.toLowerCase() === cleanId || u.mobile === cleanId)
  );

  if (!user) {
    throw new Error(
      portal === 'admin'
        ? 'Invalid Super Admin credentials.'
        : 'No account found with this email or mobile.'
    );
  }

  if (user.status === 'Deactivated') {
    throw new Error('This account has been deactivated by the Firm Owner.');
  }

  if (user.tenantId) {
    const tenant = db.get('tenants', []).find((t) => t.id === user.tenantId);
    if (tenant?.suspended) {
      throw new Error('This firm account has been suspended by Enreta Support.');
    }
    if (tenant?.status === 'Closed') {
      const expired =
        tenant.exportExpiresAt && new Date(tenant.exportExpiresAt).getTime() < Date.now();
      if (expired) {
        throw new Error('This firm account is closed and the 30-day data export window has expired.');
      }
      if (user.role !== ROLES.OWNER) {
        throw new Error('This firm account is closed. Only the Firm Owner can log in during the 30-day export window.');
      }
    }
  }

  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    const minsLeft = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
    auditService.log('failed_login', 'Attempted login while account locked', {
      userId: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
    });
    throw new Error(`Account is locked due to failed attempts. Try again in ${minsLeft} min.`);
  }

  if (user.password !== password) {
    const nextAttempts = (user.failedAttempts || 0) + 1;
    const isNowLocked = nextAttempts >= MAX_FAILED_ATTEMPTS;
    const lockedUntil = isNowLocked ? new Date(Date.now() + LOCK_DURATION_MS).toISOString() : null;

    db.update('users', user.id, {
      failedAttempts: nextAttempts,
      lockedUntil,
    });

    auditService.log(
      'failed_login',
      isNowLocked ? 'Account locked after 5 wrong attempts' : `Wrong password (attempt ${nextAttempts}/5)`,
      {
        userId: user.id,
        tenantId: user.tenantId,
        name: user.name,
        email: user.email,
        role: user.role,
      }
    );

    if (isNowLocked) {
      throw new Error('Account locked for 15 minutes after 5 failed login attempts.');
    }
    const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
    throw new Error(`Incorrect password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
  }

  // Password matched
  db.update('users', user.id, { failedAttempts: 0, lockedUntil: null });

  // Owners and Super Admin require mock 2FA OTP
  if (user.role === ROLES.OWNER || user.role === ROLES.SUPER_ADMIN) {
    const otp = generateOtp();
    db.set('pending_2fa', {
      userId: user.id,
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    return { requires2FA: true, userId: user.id, otp, role: user.role };
  }

  return finalizeLogin(user);
}

export function verifyLogin2FA({ userId, otp }) {
  const pending = db.get('pending_2fa', null);
  if (!pending || pending.userId !== userId || pending.expiresAt < Date.now()) {
    throw new Error('2FA session expired. Please sign in again.');
  }
  if (String(otp || '').trim() !== pending.otp) {
    throw new Error('Invalid 2FA verification code.');
  }

  db.remove('pending_2fa');
  const users = db.get('users', []);
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error('User not found.');

  return finalizeLogin(user);
}

function finalizeLogin(user) {
  const now = new Date().toISOString();
  const updatedUser = db.update('users', user.id, {
    lastLoginAt: now,
    status: user.status === 'Invited' ? 'Active' : user.status,
  });

  const tenants = db.get('tenants', []);
  const tenant = tenants.find((t) => t.id === user.tenantId) || null;
  const session = buildSessionPayload(updatedUser || user, tenant);

  db.set('session', session);
  auditService.log('login', `Signed in to ${user.portal} portal`, session);
  return { requires2FA: false, session };
}

export function quickDemoLogin(userId) {
  ensureSeeded();
  const users = db.get('users', []);
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error('Demo user not found.');
  db.update('users', user.id, { failedAttempts: 0, lockedUntil: null });
  return finalizeLogin(user);
}

export function startSignup({ name, firmName, mobile, email, pan, password, consent, referralCode = '' }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanMobile = String(mobile || '').trim();
  const cleanPan = String(pan || '').trim().toUpperCase();

  if (!name?.trim() || !firmName?.trim()) {
    throw new Error('Name and firm name are required.');
  }
  if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    throw new Error('Enter a valid 10-digit Indian mobile number.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Enter a valid work email address.');
  }
  if (!PAN_REGEX.test(cleanPan)) {
    throw new Error('Invalid PAN format. Expected AAAAA9999A.');
  }
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  if (!consent) {
    throw new Error('Please accept the privacy policy to continue.');
  }

  const users = db.get('users', []);
  if (users.some((u) => u.email.toLowerCase() === cleanEmail || u.mobile === cleanMobile)) {
    throw new Error('An account with this email or mobile already exists.');
  }

  const emailOtp = generateOtp();
  const mobileOtp = generateOtp();

  db.set('pending_signup', {
    name: name.trim(),
    firmName: firmName.trim(),
    mobile: cleanMobile,
    email: cleanEmail,
    pan: cleanPan,
    password,
    referralCode: String(referralCode || '').trim().toUpperCase(),
    emailOtp,
    mobileOtp,
  });

  return { emailOtp, mobileOtp };
}

export function verifySignupOtp({ emailOtp, mobileOtp }) {
  const pending = db.get('pending_signup', null);
  if (!pending) {
    throw new Error('Signup session expired. Please submit the form again.');
  }
  if (String(emailOtp || '').trim() !== pending.emailOtp) {
    throw new Error('Invalid Email OTP.');
  }
  if (String(mobileOtp || '').trim() !== pending.mobileOtp) {
    throw new Error('Invalid Mobile OTP.');
  }

  const now = new Date().toISOString();
  const tenantId = db.generateId('ten');
  const trialPlan = getPlanLimits('Trial');
  const trialExpiry = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const newTenant = {
    id: tenantId,
    firmName: pending.firmName,
    pan: pending.pan,
    state: 'Maharashtra',
    address: '',
    gstin: '',
    plan: trialPlan.name,
    memberLimit: trialPlan.memberLimit,
    clientLimit: trialPlan.clientLimit,
    storageLimitBytes: trialPlan.storageLimitBytes,
    subscriptionStartAt: now,
    subscriptionExpiresAt: trialExpiry,
    trialEndsAt: trialExpiry,
    autoRenew: false,
    referralCode: `REF-${pending.pan.slice(0, 5)}`,
    referredBy: pending.referralCode || null,
    firstPaidDiscountUsed: false,
    overrides: {},
    settings: {
      reviewerCanViewCredentials: false,
      staffCanFileReturns: false,
    },
    createdAt: now,
    updatedAt: now,
  };

  const newUser = {
    id: db.generateId('usr'),
    tenantId,
    portal: 'filer',
    name: pending.name,
    email: pending.email,
    mobile: pending.mobile,
    password: pending.password,
    role: ROLES.OWNER,
    status: 'Active',
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 1,
    lastLoginAt: now,
  };

  const tenants = db.get('tenants', []);
  const users = db.get('users', []);
  db.set('tenants', [...tenants, newTenant]);
  db.set('users', [...users, newUser]);
  db.remove('pending_signup');

  const session = buildSessionPayload(newUser, newTenant);
  db.set('session', session);
  auditService.log('signup', `Created firm ${newTenant.firmName} with 14-day trial`, session);
  captureSignupLead({
    name: newUser.name,
    firmName: newTenant.firmName,
    mobile: newUser.mobile,
    email: newUser.email,
    tenantId: newTenant.id,
  });
  return { session };
}

export function requestPasswordReset(identifier, portal = 'filer') {
  ensureSeeded();
  const cleanId = String(identifier || '').trim().toLowerCase();
  const users = db.get('users', []);
  const user = users.find(
    (u) => u.portal === portal && (u.email.toLowerCase() === cleanId || u.mobile === cleanId)
  );
  if (!user) {
    throw new Error('No matching account found.');
  }

  const otp = generateOtp();
  db.set('pending_reset', { userId: user.id, otp, expiresAt: Date.now() + 5 * 60 * 1000 });
  return { otp, userId: user.id };
}

export function resetPassword({ otp, newPassword }) {
  const pending = db.get('pending_reset', null);
  if (!pending || pending.expiresAt < Date.now()) {
    throw new Error('Reset OTP expired. Request a new one.');
  }
  if (String(otp || '').trim() !== pending.otp) {
    throw new Error('Invalid OTP.');
  }
  if (!newPassword || newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters.');
  }

  const user = db.update('users', pending.userId, {
    password: newPassword,
    failedAttempts: 0,
    lockedUntil: null,
  });
  db.remove('pending_reset');

  if (user) {
    auditService.log('password_reset', 'Password reset via OTP', {
      userId: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  }
  return true;
}

export function logout() {
  const session = db.get('session', null);
  if (session) {
    auditService.log('logout', 'Signed out of session', session);
  }
  db.remove('session');
}

export function logoutAllDevices() {
  const session = getSession();
  if (!session) return;

  const users = db.get('users', []);
  const user = users.find((u) => u.id === session.userId);
  if (user) {
    db.update('users', user.id, { tokenVersion: (user.tokenVersion || 1) + 1 });
  }
  auditService.log('logout_all_devices', 'Invalidated all active session tokens', session);
  db.remove('session');
}
