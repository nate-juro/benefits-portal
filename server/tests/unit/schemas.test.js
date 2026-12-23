'use strict';

const schemas = require('../../src/lib/schemas');

const field = (name, value) => schemas.submitApplication.shape[name].safeParse(value).success;

describe('fake-data guard', () => {
  test.each([['000-12-3456', true], ['666-12-3456', true], ['123-45-6789', false], ['900-12-3456', false], ['000123456', false]])(
    'SSN %s accepted: %s', (value, ok) => expect(field('ssn', value)).toBe(ok));
  test.each([['217-555-0123', true], ['217-555-0199', true], ['217-555-0200', false], ['217-867-5309', false]])(
    'phone %s accepted: %s', (value, ok) => expect(field('phone', value)).toBe(ok));
  test.each([['a@example.com', true], ['A@EXAMPLE.org', true], ['a@sub.example.com', true], ['a@demo.test', true],
    ['a@gmail.com', false], ['a@notexample.com', false], ['a@example.com.evil.io', false]])(
    'email %s accepted: %s', (email, ok) => expect(
      schemas.register.safeParse({ fullName: 'A', email, password: 'several plain words' }).success).toBe(ok));
});

test.each([['1991-02-29', false], ['1992-02-29', true], ['2999-01-01', false], ['1899-12-31', false]])(
  'date of birth %s accepted: %s', (value, ok) => expect(field('dateOfBirth', value)).toBe(ok));

test.each([['short', false], ['aaaaaaaaaaaaaaaaaaaa', false], ['passwordpassword', false], ['river otter lamp post', true],
  ['my name is zedric ok', false]])(
  'password "%s" accepted: %s', (password, ok) => expect(
    schemas.register.safeParse({ fullName: 'A', email: 'zedric@example.com', password }).success).toBe(ok));

test('drafts may be incomplete but not wrong, and unknown fields are refused', () => {
  const base = { program: 'food', contentVersion: 1 };
  expect(schemas.saveApplication.safeParse(base).success).toBe(true);
  expect(schemas.saveApplication.safeParse({ ...base, zip: '' }).data.zip).toBeNull();
  expect(schemas.saveApplication.safeParse({ ...base, zip: '12' }).success).toBe(false);
  expect(schemas.saveApplication.safeParse({ ...base, status: 'approved' }).success).toBe(false);
});

test('a summary cannot be approved without confirming the check', () => {
  const content = { overview: 'x', keyFacts: [], missingInformation: [], questionsForCaseworker: [] };
  expect(schemas.reviewSummary.safeParse({ decision: 'approve', content }).success).toBe(false);
  expect(schemas.reviewSummary.safeParse({ decision: 'approve', content, confirmedAccurate: false }).success).toBe(false);
  expect(schemas.reviewSummary.safeParse({ decision: 'approve', content, confirmedAccurate: true }).success).toBe(true);
});
