'use strict';

const { redactText } = require('../../lib/redact');
const { screenIncome } = require('../../lib/screening');

/**
 * Builds the only data an AI provider ever sees. It is an allowlist: names, SSN, date of birth,
 * phone, address, city, ZIP and case number are never copied in, and free text is redacted.
 */
function buildFacts(detail, thisYear = new Date().getFullYear()) {
  const names = [detail.firstName, detail.lastName, `${detail.firstName} ${detail.lastName}`, detail.address,
    ...detail.householdMembers.flatMap((m) => [m.fullName, ...m.fullName.split(/\s+/)])];
  return {
    program: detail.program,
    applicantAge: Math.max(0, thisYear - Number(detail.dateOfBirth.slice(0, 4))),
    householdSize: detail.householdSize,
    otherHouseholdMembers: detail.householdMembers.map((m) => ({
      relationship: m.relationship, approximateAge: Math.max(0, thisYear - m.birthYear),
    })),
    employmentStatus: detail.employmentStatus,
    monthlyIncomeDollars: detail.monthlyIncomeCents / 100,
    monthlyExpensesDollars: detail.monthlyExpensesCents / 100,
    demoIncomeCheck: screenIncome(detail).result,
    applicantStatement: redactText(detail.circumstances, names),
  };
}

module.exports = { buildFacts };
