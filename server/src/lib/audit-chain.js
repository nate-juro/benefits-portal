'use strict';

const crypto = require('node:crypto');

const GENESIS = '0'.repeat(64);

/** JSON with sorted keys. Postgres jsonb does not keep key order, so hashing needs a stable form. */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * HMAC over the entry plus the previous entry's hash. Changing, removing or reordering a row breaks
 * every hash after it, and without the key the chain cannot be recomputed from the database alone.
 */
function hashEntry(entry, prevHash, key) {
  const payload = canonicalJson([
    new Date(entry.occurred_at).toISOString(), entry.actor_id, entry.actor_role, entry.action,
    entry.entity_type, entry.entity_id, entry.outcome, entry.ip, entry.request_id, entry.details,
    prevHash,
  ]);
  return crypto.createHmac('sha256', key).update(payload).digest('hex');
}

/** Checks rows in id order. `start` is the hash that should precede the first row. */
function verifyRows(rows, key, start = GENESIS) {
  let prev = start;
  for (const row of rows) {
    if (row.prev_hash !== prev || row.hash !== hashEntry(row, prev, key)) {
      return { valid: false, brokenAtId: String(row.id), lastHash: prev };
    }
    prev = row.hash;
  }
  return { valid: true, brokenAtId: null, lastHash: prev };
}

module.exports = { GENESIS, canonicalJson, hashEntry, verifyRows };
