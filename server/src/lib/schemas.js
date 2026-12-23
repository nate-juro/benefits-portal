'use strict';

const { z } = require('zod');

/*
 * Fake-data guard. This is a demonstration, so the API refuses identifiers that could belong to a
 * real person:
 *   - SSNs must start with 000 or 666, which the Social Security Administration never assigns.
 *   - Phone numbers must be 555-0100 to 555-0199, the range set aside for fiction.
 *   - Email addresses must use a domain reserved for examples and testing (RFC 2606).
 */
const FAKE_SSN = /^(000|666)-\d{2}-\d{4}$/;
const FAKE_PHONE = /^\d{3}-555-01\d{2}$/;
const FAKE_EMAIL_DOMAIN = /(@|\.)(example\.(com|org|net)|example|test|invalid)$/i;

const text = (max) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const name = text(80).min(1, 'Enter a name.');

const email = z.email('Enter an email address, like name@example.com.')
  .max(254)
  .transform((v) => v.toLowerCase())
  .refine((v) => FAKE_EMAIL_DOMAIN.test(v), 'This is a demo. Use a made-up address ending in @example.com.');

const COMMON_PASSWORDS = ['passwordpassword', '123456789012345', 'qwertyuiopasdfg', 'letmeinletmeinletmein'];

const register = z.object({
  fullName: name,
  email,
  // Length over composition rules, as NIST SP 800-63B recommends.
  password: z.string().min(15, 'Use at least 15 characters.').max(128, 'Use 128 characters or fewer.'),
}).refine((v) => !COMMON_PASSWORDS.includes(v.password.toLowerCase()) && !/^(.)\1+$/.test(v.password), {
  path: ['password'], message: 'That password is too easy to guess. Try a phrase of several words.',
}).refine((v) => {
  const localPart = v.email.split('@')[0];
  return localPart.length < 4 || !v.password.toLowerCase().includes(localPart);
}, {
  path: ['password'], message: 'Do not use your email address in your password.',
});

const login = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').max(254).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const isRealDate = (v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};

const member = z.object({
  fullName: name,
  relationship: z.enum(['spouse_partner', 'child', 'parent', 'other'], 'Select a relationship.'),
  birthYear: z.number('Enter a 4-digit year.').int()
    .min(1900, 'Enter a year from 1900 on.')
    .refine((y) => y <= new Date().getFullYear(), 'Enter a year that is not in the future.'),
});

const cents = z.number('Enter an amount.').int().min(0, 'Enter 0 or more.').max(100_000_000, 'Enter a smaller amount.');

const fields = {
  program: z.enum(['food', 'medical', 'cash', 'energy'], 'Select a program.'),
  firstName: name,
  lastName: name,
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a full date of birth.')
    .refine(isRealDate, 'Enter a real date.')
    .refine((v) => v >= '1900-01-01' && new Date(v) <= new Date(), 'Enter a date in the past.'),
  ssn: z.string().regex(FAKE_SSN, 'This is a demo. Enter a made-up number starting with 000 or 666, like 000-12-3456.'),
  phone: z.string().regex(FAKE_PHONE, 'This is a demo. Enter a made-up number like 217-555-0123.'),
  address: text(200).min(1, 'Enter a street address.'),
  city: text(80).min(1, 'Enter a city.'),
  zip: z.string().regex(/^\d{5}$/, 'Enter a 5-digit ZIP code.'),
  employmentStatus: z.enum(['employed', 'self_employed', 'unemployed', 'retired', 'unable_to_work'],
    'Select an employment status.'),
  monthlyIncomeCents: cents,
  monthlyExpensesCents: cents,
  circumstances: text(3000).min(1, 'Tell us about your situation.'),
};

const createApplication = z.strictObject({ program: fields.program });

// A draft can be incomplete, but anything that is filled in still has to be valid.
const saveApplication = z.strictObject({
  ...Object.fromEntries(Object.entries(fields).map(([key, schema]) =>
    [key, key === 'program' ? schema : z.preprocess((v) => (v === '' ? null : v), schema.nullable().optional())])),
  householdMembers: z.array(member).max(15, 'List 15 people or fewer.').default([]),
  contentVersion: z.number().int(),
});

// Every field must be present before an application can be submitted.
const submitApplication = z.object({ ...fields, householdMembers: z.array(member).max(15) });

const shortReason = text(2000).min(5, 'Enter at least 5 characters.');

const changeStatus = z.strictObject({
  status: z.enum(['info_requested', 'approved', 'denied']),
  message: shortReason,
});
const addNote = z.strictObject({ body: text(4000).min(1, 'Enter a note.') });
const revealSsn = z.strictObject({ reason: text(300).min(5, 'Enter a reason of at least 5 characters.') });

const bullets = z.array(text(600).min(1)).max(12);
const summaryContent = z.strictObject({
  overview: text(2500).min(1, 'Enter an overview.'),
  keyFacts: bullets,
  missingInformation: bullets,
  questionsForCaseworker: bullets,
});

const reviewSummary = z.discriminatedUnion('decision', [
  z.strictObject({
    decision: z.literal('approve'),
    content: summaryContent,
    confirmedAccurate: z.literal(true, 'Confirm that you checked the summary against the application.'),
  }),
  z.strictObject({ decision: z.literal('reject'), note: shortReason }),
]);

const page = z.coerce.number().int().min(1).max(10000).default(1);
const caseQuery = z.object({
  status: z.enum(['submitted', 'in_review', 'info_requested', 'approved', 'denied', 'withdrawn']).optional(),
  program: fields.program.optional(),
  assigned: z.enum(['me', 'none']).optional(),
  q: text(100).optional(),
  page,
});
const auditQuery = z.object({
  action: text(60).optional(),
  outcome: z.enum(['success', 'failure', 'denied']).optional(),
  page,
});

const uuid = z.uuid();

module.exports = {
  register, login, createApplication, saveApplication, submitApplication, changeStatus, addNote,
  revealSsn, summaryContent, reviewSummary, caseQuery, auditQuery, uuid,
};
