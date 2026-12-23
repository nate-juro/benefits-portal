'use strict';

const { encryptField, decryptField, maskSsn, hashPassword, verifyPassword, safeEqual } = require('../../src/lib/crypto');

describe('field encryption', () => {
  test('round trips and hides the value', () => {
    const stored = encryptField('000-12-3456', 'app1:ssn');
    expect(stored).toMatch(/^v1:/);
    expect(stored).not.toContain('3456');
    expect(decryptField(stored, 'app1:ssn')).toBe('000-12-3456');
  });

  test('encrypting the same value twice gives different ciphertext', () => {
    expect(encryptField('same', 'a:b')).not.toBe(encryptField('same', 'a:b'));
  });

  test('refuses ciphertext moved to another record or field', () => {
    const stored = encryptField('000-12-3456', 'app1:ssn');
    expect(() => decryptField(stored, 'app2:ssn')).toThrow();
    expect(() => decryptField(stored, 'app1:phone')).toThrow();
  });

  test('refuses ciphertext that was changed', () => {
    const parts = encryptField('000-12-3456', 'a:b').split(':');
    const data = Buffer.from(parts[3], 'base64');
    data[0] ^= 1;
    parts[3] = data.toString('base64');
    expect(() => decryptField(parts.join(':'), 'a:b')).toThrow();
  });

  test('keeps blanks as null', () => {
    expect(encryptField('', 'a:b')).toBeNull();
    expect(decryptField(null, 'a:b')).toBeNull();
  });
});

test('maskSsn shows only the last four digits', () => {
  expect(maskSsn('000-12-3456')).toBe('***-**-3456');
  expect(maskSsn(null)).toBeNull();
});

describe('passwords', () => {
  test('verifies the right password only, with a unique salt each time', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
    expect(await verifyPassword('correct horse batterY', hash)).toBe(false);
    expect(await hashPassword('correct horse battery')).not.toBe(hash);
  });
});

test('safeEqual handles different lengths', () => {
  expect(safeEqual('abc', 'abc')).toBe(true);
  expect(safeEqual('', 'abc')).toBe(false);
});
