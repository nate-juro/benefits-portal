export const PROGRAMS = {
  food: { name: 'Food assistance', about: 'Help buying groceries each month.' },
  medical: { name: 'Medical assistance', about: 'Help paying for doctor visits and prescriptions.' },
  cash: { name: 'Cash assistance', about: 'Short-term help with basic living costs.' },
  energy: { name: 'Energy assistance', about: 'Help with heating and cooling bills.' },
};

export const STATUSES = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_review: 'In review',
  info_requested: 'Information needed',
  approved: 'Approved',
  denied: 'Denied',
  withdrawn: 'Withdrawn',
};

export const EMPLOYMENT = {
  employed: 'Employed',
  self_employed: 'Self-employed',
  unemployed: 'Unemployed',
  retired: 'Retired',
  unable_to_work: 'Unable to work',
};

export const RELATIONSHIPS = {
  spouse_partner: 'Spouse or partner',
  child: 'Child',
  parent: 'Parent',
  other: 'Other',
};

export const formatDate = (value) => value
  ? new Date(value).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not yet';

export const formatDateTime = (value) =>
  new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** A calendar date such as a birthday has no time zone, so it is formatted in UTC. */
export const formatBirthday = (value) => value
  ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }) : '';

export const formatMoney = (cents) => cents === null || cents === undefined ? ''
  : (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/** "$1,234.5" becomes 123450. Blank becomes null. Anything unclear becomes NaN, so it fails validation. */
export function dollarsToCents(text) {
  const cleaned = String(text ?? '').trim().replace(/^\$/, '');
  if (cleaned === '') return null;
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned.replaceAll(',', '')) * 100);
}

export const centsToDollars = (cents) => cents === null || cents === undefined ? '' : (cents / 100).toFixed(2);

export const linesToList = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);
