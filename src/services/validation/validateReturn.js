import { compareRegimes } from '../../taxEngine/compute';
import { VALIDATION_RULES } from './rules';

/**
 * Evaluates all data-driven validation rules against a return and its client.
 */
export function validateReturn(ret, client) {
  if (!ret?.data) {
    return {
      isValid: false,
      errors: [{ id: 'NO_DATA', severity: 'error', step: 'personal', fieldPath: '', message: 'Return data missing.' }],
      warnings: [],
      byStep: {},
    };
  }

  const comparison = compareRegimes(ret.data);
  const activeRegime = ret.regime === 'auto' ? comparison.recommended : ret.regime;
  const activeTax = comparison[activeRegime];
  const ctx = { ret, client, data: ret.data, activeRegime, activeTax };

  const errors = [];
  const warnings = [];
  const byStep = {};

  for (const rule of VALIDATION_RULES) {
    if (rule.check(ctx)) {
      const item = {
        id: rule.id,
        severity: rule.severity,
        step: rule.step,
        fieldPath: rule.fieldPath,
        message: rule.message,
      };
      if (rule.severity === 'error') errors.push(item);
      else warnings.push(item);

      if (!byStep[rule.step]) byStep[rule.step] = { errors: [], warnings: [] };
      if (rule.severity === 'error') byStep[rule.step].errors.push(item);
      else byStep[rule.step].warnings.push(item);
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    byStep,
  };
}
