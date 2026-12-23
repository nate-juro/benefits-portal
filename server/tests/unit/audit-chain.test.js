'use strict';

const { GENESIS, canonicalJson, hashEntry, verifyRows } = require('../../src/lib/audit-chain');

const key = Buffer.alloc(32, 7);

function buildChain(count) {
  let prev = GENESIS;
  return Array.from({ length: count }, (_, i) => {
    const row = {
      id: i + 1, occurred_at: new Date(1700000000000 + i * 1000), actor_id: 'u1', actor_role: 'caseworker',
      action: 'case.view', entity_type: 'application', entity_id: `a${i}`, outcome: 'success', ip: null,
      request_id: null, details: { b: 1, a: { d: 2, c: 3 } }, prev_hash: prev,
    };
    row.hash = hashEntry(row, prev, key);
    prev = row.hash;
    return row;
  });
}

test('key order does not change the canonical form', () => {
  expect(canonicalJson({ b: 1, a: [{ d: 1, c: null }] })).toBe(canonicalJson({ a: [{ c: null, d: 1 }], b: 1 }));
});

test('accepts an untouched chain', () => {
  expect(verifyRows(buildChain(5), key)).toMatchObject({ valid: true, brokenAtId: null });
});

test.each([
  ['an edited row', (rows) => { rows[2].outcome = 'denied'; }, '3'],
  ['edited details', (rows) => { rows[1].details = { b: 1, a: { d: 2, c: 4 } }; }, '2'],
  ['a deleted row', (rows) => { rows.splice(2, 1); }, '4'],
  ['swapped rows', (rows) => { [rows[1], rows[2]] = [rows[2], rows[1]]; }, '3'],
])('detects %s', (_, tamper, brokenAtId) => {
  const rows = buildChain(5);
  tamper(rows);
  expect(verifyRows(rows, key)).toMatchObject({ valid: false, brokenAtId });
});

test('a forger without the key cannot rebuild the chain', () => {
  const rows = buildChain(2);
  rows[1].outcome = 'denied';
  rows[1].hash = hashEntry(rows[1], rows[1].prev_hash, Buffer.alloc(32, 9));
  expect(verifyRows(rows, key).valid).toBe(false);
});
