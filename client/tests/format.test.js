import { centsToDollars, dollarsToCents, formatBirthday, linesToList } from '../src/lib/format.js';
import { stepFor, toRequest } from '../src/pages/ApplicationForm.jsx';

describe('dollarsToCents', () => {
  test.each([
    ['1840', 184000], ['$1,840.50', 184050], ['0', 0], ['19.99', 1999], ['0.1', 10], ['1,234,567.89', 123456789],
  ])('reads %s', (text, cents) => expect(dollarsToCents(text)).toBe(cents));

  test('treats blank as not answered, not as zero', () => {
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('  ')).toBeNull();
  });

  test.each(['abc', '-5', '1.234', '1,23', '12 dollars', '1e5'])('refuses %s', (text) =>
    expect(dollarsToCents(text)).toBeNaN());

  test('survives a round trip', () => expect(dollarsToCents(centsToDollars(184005))).toBe(184005));
});

test('a birthday does not shift with the local time zone', () => {
  expect(formatBirthday('1991-04-01')).toBe('April 1, 1991');
});

test('linesToList drops blank lines', () => {
  expect(linesToList(' one \n\n two\n')).toEqual(['one', 'two']);
});

describe('application form helpers', () => {
  test('finds the step that owns a field, including nested ones', () => {
    expect(stepFor('ssn')).toBe(0);
    expect(stepFor('householdMembers.2.birthYear')).toBe(1);
    expect(stepFor('unknown')).toBe(-1);
  });

  test('sends unclear amounts as typed, so the server refuses them instead of storing blank', () => {
    const form = { monthlyIncomeCents: 'lots', monthlyExpensesCents: '', householdMembers: [{ birthYear: '20x' }], ssn: '' };
    const request = toRequest(form, { program: 'food', contentVersion: 3 });
    expect(request).toMatchObject({ monthlyIncomeCents: 'lots', monthlyExpensesCents: null, ssn: null, contentVersion: 3 });
    expect(request.householdMembers[0].birthYear).toBe('20x');
  });
});
