import { buildItrJson, validateItrJsonSchema } from './itrJson';
import { validateReturn } from './validation/validateReturn';

/**
 * Runs pre-filing validation checks using the M7 Validation Engine + Ajv JSON Schema.
 * Returns { canFile, errors: string[], warnings: string[], schemaErrors: string[] }.
 */
export function runPreFilingChecks(ret, client) {
  if (!ret) {
    return { canFile: false, errors: ['Return record not found.'], warnings: [], schemaErrors: [] };
  }

  const errors = [];
  if (ret.status !== 'Approved') {
    errors.push(`Return status is "${ret.status}". Only Approved returns can be filed.`);
  }
  if (!client) {
    errors.push('Associated client record not found.');
  } else if (client.eriConsent !== 'Active') {
    errors.push(
      `Client ERI taxpayer consent is "${client.eriConsent || 'Not Requested'}". Consent must be Active before filing.`
    );
  }

  const val = validateReturn(ret, client);
  val.errors.forEach((e) => errors.push(e.message));
  const warnings = val.warnings.map((w) => w.message);

  let schemaErrors = [];
  if (ret.data && client) {
    const json = buildItrJson(ret, client);
    const schemaRes = validateItrJsonSchema(json);
    if (!schemaRes.valid) {
      schemaErrors = schemaRes.errors;
      schemaRes.errors.forEach((se) => errors.push(`ITR JSON Schema: ${se}`));
    }
  }

  return {
    canFile: errors.length === 0,
    errors,
    warnings,
    schemaErrors,
  };
}
