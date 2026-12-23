'use strict';

/**
 * An income check using INVENTED limits. It gives caseworkers context and never decides a case.
 * These numbers do not match any real program.
 */
const DEMO_LIMITS = {
  food: { base: 200000, perPerson: 70000 },
  medical: { base: 220000, perPerson: 75000 },
  cash: { base: 90000, perPerson: 35000 },
  energy: { base: 240000, perPerson: 80000 },
};

function screenIncome({ program, householdSize, monthlyIncomeCents }) {
  const limit = DEMO_LIMITS[program];
  if (!limit || !householdSize || monthlyIncomeCents === null || monthlyIncomeCents === undefined) {
    return { result: 'incomplete', limitCents: null, percentOfLimit: null };
  }
  const limitCents = limit.base + limit.perPerson * (householdSize - 1);
  return {
    result: monthlyIncomeCents <= limitCents ? 'within_limit' : 'over_limit',
    limitCents,
    percentOfLimit: Math.round((monthlyIncomeCents / limitCents) * 100),
  };
}

module.exports = { DEMO_LIMITS, screenIncome };
