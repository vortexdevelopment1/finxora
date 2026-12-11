import * as db from './db';

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const DEFAULT_PLANS = {
  Trial: {
    id: 'Trial',
    name: 'Trial',
    durationDays: 14,
    priceYearly: 0,
    memberLimit: 3,
    clientLimit: 25,
    storageLimitBytes: 500 * MB,
    unlimitedReturns: true,
    features: {
      bulkFiling: true,
      whatsapp: false,
      reportExports: true,
      apiLogs: false,
      customBranding: false,
    },
  },
  Solo: {
    id: 'Solo',
    name: 'Solo',
    durationDays: 365,
    priceYearly: 4999,
    memberLimit: 1,
    clientLimit: 100,
    storageLimitBytes: 5 * GB,
    unlimitedReturns: true,
    features: {
      bulkFiling: false,
      whatsapp: false,
      reportExports: true,
      apiLogs: false,
      customBranding: false,
    },
  },
  Professional: {
    id: 'Professional',
    name: 'Professional',
    durationDays: 365,
    priceYearly: 14999,
    memberLimit: 10,
    clientLimit: 500,
    storageLimitBytes: 20 * GB,
    unlimitedReturns: true,
    features: {
      bulkFiling: true,
      whatsapp: true,
      reportExports: true,
      apiLogs: true,
      customBranding: false,
    },
  },
  Enterprise: {
    id: 'Enterprise',
    name: 'Enterprise',
    durationDays: 365,
    priceYearly: 39999,
    memberLimit: 50,
    clientLimit: Infinity,
    storageLimitBytes: 100 * GB,
    unlimitedReturns: true,
    features: {
      bulkFiling: true,
      whatsapp: true,
      reportExports: true,
      apiLogs: true,
      customBranding: true,
    },
  },
};

export function getAllPlans() {
  const stored = db.get('plans', null);
  if (stored && typeof stored === 'object' && Object.keys(stored).length > 0) {
    // Restore Infinity for Enterprise clientLimit if serialized as null
    const hydrated = {};
    for (const [k, v] of Object.entries(stored)) {
      hydrated[k] = {
        ...v,
        clientLimit: v.clientLimit === null ? Infinity : v.clientLimit,
      };
    }
    return hydrated;
  }
  return DEFAULT_PLANS;
}

export function getPlanLimits(planName = 'Trial', tenant = null) {
  const all = getAllPlans();
  const base = all[planName] || all.Trial || DEFAULT_PLANS.Trial;
  const ov = tenant?.overrides || {};

  return {
    ...base,
    priceYearly: ov.customPrice !== undefined ? ov.customPrice : base.priceYearly,
    memberLimit:
      ov.memberLimit !== undefined
        ? ov.memberLimit
        : tenant?.memberLimit !== undefined
          ? tenant.memberLimit
          : base.memberLimit,
    clientLimit:
      ov.clientLimit !== undefined
        ? ov.clientLimit
        : tenant?.clientLimit !== undefined
          ? tenant.clientLimit
          : base.clientLimit,
    storageLimitBytes:
      ov.storageLimitBytes !== undefined
        ? ov.storageLimitBytes
        : tenant?.storageLimitBytes !== undefined
          ? tenant.storageLimitBytes
          : base.storageLimitBytes,
    features: {
      ...base.features,
      ...(ov.features || {}),
    },
  };
}
