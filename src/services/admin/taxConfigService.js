import { AY_2025_26 } from '../../taxEngine/rules/AY2025-26';
import { AY_2026_27 } from '../../taxEngine/rules/AY2026-27';
import { TY_2026_27 } from '../../taxEngine/rules/TY2026-27';
import * as auditService from '../auditService';
import { getSession } from '../authService';
import * as db from '../db';
import { hasAdminPermission } from './staffRoleService';

export const TAX_RULE_YEARS = ['AY 2025-26', 'AY 2026-27', 'TY 2026-27'];
export const ITR_FORMS = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4', 'ITR-5', 'ITR-6', 'ITR-7'];

const RULES_MAP = {
  'AY 2025-26': AY_2025_26,
  'AY 2026-27': AY_2026_27,
  'TY 2026-27': TY_2026_27,
};

function defaultTaxConfigState() {
  return {
    verifiedYears: {
      'AY 2025-26': { verified: false, verifiedBy: null, verifiedAt: null, reason: '' },
      'AY 2026-27': { verified: false, verifiedBy: null, verifiedAt: null, reason: '' },
      'TY 2026-27': { verified: false, verifiedBy: null, verifiedAt: null, reason: '' },
    },
    enabledYears: {
      'AY 2025-26': true,
      'AY 2026-27': true,
      'TY 2026-27': true,
    },
    enabledForms: {
      'ITR-1': true,
      'ITR-2': true,
      'ITR-3': true,
      'ITR-4': true,
      'ITR-5': true,
      'ITR-6': true,
      'ITR-7': true,
    },
  };
}

export function getTaxConfigState() {
  const defaults = defaultTaxConfigState();
  const saved = db.get('tax_config_state', {});
  return {
    verifiedYears: { ...defaults.verifiedYears, ...(saved.verifiedYears || {}) },
    enabledYears: { ...defaults.enabledYears, ...(saved.enabledYears || {}) },
    enabledForms: { ...defaults.enabledForms, ...(saved.enabledForms || {}) },
  };
}

export function getTaxRuleBundle(ay) {
  const rule = RULES_MAP[ay];
  if (!rule) return null;
  const state = getTaxConfigState();
  const ver = state.verifiedYears[ay] || {};
  return {
    ay,
    rule,
    verified: Boolean(ver.verified || rule.verified),
    verifiedBy: ver.verifiedBy || null,
    verifiedAt: ver.verifiedAt || null,
    reason: ver.reason || '',
    enabledForFiling: state.enabledYears[ay] !== false,
  };
}

export function isYearVerified(ay) {
  const bundle = getTaxRuleBundle(ay);
  return Boolean(bundle?.verified);
}

export function getEnabledAssessmentYears() {
  const state = getTaxConfigState();
  return TAX_RULE_YEARS.filter((ay) => state.enabledYears[ay] !== false);
}

export function getEnabledItrForms() {
  const state = getTaxConfigState();
  return ITR_FORMS.filter((f) => state.enabledForms[f] !== false);
}

export function markYearVerified(ay, reason) {
  const session = getSession();
  if (!session || session.portal !== 'admin') {
    throw new Error('Access denied: Admin session required.');
  }
  const roles = session.adminRoles || [];
  const allowed =
    roles.includes('role_super_admin') ||
    roles.includes('role_tax_content') ||
    session.role === 'Super Admin';
  if (!allowed || !hasAdminPermission(session, 'Tax Configuration', 'Approve')) {
    throw new Error('Only Tax Content & Compliance or Super Admin can mark tax rules verified.');
  }
  if (!reason?.trim()) {
    throw new Error('A verification reason/reference is required.');
  }
  if (!RULES_MAP[ay]) throw new Error('Invalid assessment year.');

  const state = getTaxConfigState();
  const prev = state.verifiedYears[ay]?.verified || false;
  state.verifiedYears[ay] = {
    verified: true,
    verifiedBy: session.name,
    verifiedAt: new Date().toISOString(),
    reason: reason.trim(),
  };
  db.set('tax_config_state', state);

  auditService.log('admin_tax_config_verified', `Marked ${ay} tax rules as verified: ${reason.trim()}`, null, {
    entity: `Tax Rules (${ay})`,
    beforeAfter: `verified: ${prev} → true`,
  });

  return getTaxRuleBundle(ay);
}

export function toggleYearFilingEnabled(ay) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tax Configuration', 'Edit')) {
    throw new Error('Access denied: missing Tax Configuration (Edit) permission.');
  }
  if (!RULES_MAP[ay]) throw new Error('Invalid assessment year.');

  const state = getTaxConfigState();
  const prev = state.enabledYears[ay] !== false;
  state.enabledYears[ay] = !prev;
  db.set('tax_config_state', state);

  auditService.log(
    'admin_tax_year_toggle',
    `${!prev ? 'Enabled' : 'Disabled'} ${ay} for new filings`,
    null,
    { entity: `Tax Year (${ay})`, beforeAfter: `enabled: ${prev} → ${!prev}` }
  );

  return state;
}

export function toggleFormFilingEnabled(formName) {
  const session = getSession();
  if (!hasAdminPermission(session, 'Tax Configuration', 'Edit')) {
    throw new Error('Access denied: missing Tax Configuration (Edit) permission.');
  }
  if (!ITR_FORMS.includes(formName)) throw new Error('Invalid ITR form.');

  const state = getTaxConfigState();
  const prev = state.enabledForms[formName] !== false;
  state.enabledForms[formName] = !prev;
  db.set('tax_config_state', state);

  auditService.log(
    'admin_tax_form_toggle',
    `${!prev ? 'Enabled' : 'Disabled'} ${formName} for new filings`,
    null,
    { entity: `ITR Form (${formName})`, beforeAfter: `enabled: ${prev} → ${!prev}` }
  );

  return state;
}
