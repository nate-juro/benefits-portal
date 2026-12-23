'use strict';

const { checkTransition, TRANSITIONS } = require('../../src/lib/workflow');
const { screenIncome } = require('../../src/lib/screening');

describe('case workflow', () => {
  const decide = { from: 'in_review', to: 'approved', role: 'caseworker', isAssigned: true, message: 'You qualify.' };

  test('an assigned caseworker can decide a case with a message', () => {
    expect(checkTransition(decide)).toEqual({ ok: true });
  });
  test('an unassigned caseworker cannot', () => {
    expect(checkTransition({ ...decide, isAssigned: false }).reason).toBe('not_assigned');
  });
  test.each([undefined, '', '   '])('a decision without a message (%p) is refused', (message) => {
    expect(checkTransition({ ...decide, message }).reason).toBe('message_required');
  });
  test('applicants can never approve or deny', () => {
    expect(TRANSITIONS.filter((t) => t.role === 'applicant' && ['approved', 'denied'].includes(t.to))).toEqual([]);
  });
  test('cases cannot be decided before review', () => {
    expect(checkTransition({ ...decide, from: 'submitted' }).reason).toBe('not_allowed');
  });
  test.each(['approved', 'denied', 'withdrawn'])('%s is final', (from) => {
    expect(TRANSITIONS.filter((t) => t.from === from)).toEqual([]);
  });
});

describe('demo income check', () => {
  test('the limit grows with the household, and income at the limit counts as within it', () => {
    expect(screenIncome({ program: 'food', householdSize: 1, monthlyIncomeCents: 200000 }))
      .toEqual({ result: 'within_limit', limitCents: 200000, percentOfLimit: 100 });
    expect(screenIncome({ program: 'food', householdSize: 1, monthlyIncomeCents: 200001 }).result).toBe('over_limit');
    expect(screenIncome({ program: 'food', householdSize: 3, monthlyIncomeCents: 200001 }).limitCents).toBe(340000);
  });
  test('zero income is an answer, and missing income is not', () => {
    expect(screenIncome({ program: 'cash', householdSize: 1, monthlyIncomeCents: 0 }).result).toBe('within_limit');
    expect(screenIncome({ program: 'cash', householdSize: 1, monthlyIncomeCents: null }).result).toBe('incomplete');
  });
});
