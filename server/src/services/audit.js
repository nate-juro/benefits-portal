'use strict';

const config = require('../config');
const { query, transaction } = require('../db');
const { GENESIS, hashEntry, verifyRows } = require('../lib/audit-chain');

const CHAIN_LOCK = 80053; // any constant; serializes writers so the chain cannot fork

/**
 * Appends an audit entry. Pass the transaction's client so the entry commits together with the
 * change it describes. If the entry cannot be written, the change is rolled back too.
 *
 * `details` must never contain passwords, SSNs, contact details or free text people typed.
 */
async function record(client, ctx, { action, entityType = null, entityId = null, outcome = 'success', details = {} }) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [CHAIN_LOCK]);
  const last = await client.query('SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1');
  const prevHash = last.rows[0]?.hash ?? GENESIS;
  const entry = {
    occurred_at: new Date().toISOString(),
    actor_id: ctx.user?.id ?? null,
    actor_role: ctx.user?.role ?? null,
    action, entity_type: entityType, entity_id: entityId, outcome,
    ip: ctx.ip ?? null,
    request_id: ctx.requestId ?? null,
    details,
  };
  const hash = hashEntry(entry, prevHash, config.auditHmacKey);
  await client.query(
    `INSERT INTO audit_logs (occurred_at, actor_id, actor_role, action, entity_type, entity_id,
                             outcome, ip, request_id, details, prev_hash, hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [entry.occurred_at, entry.actor_id, entry.actor_role, action, entityType, entityId, outcome,
      entry.ip, entry.request_id, JSON.stringify(details), prevHash, hash]);
}

/** For events that are not part of another change, such as a denied request. */
const recordAlone = (ctx, event) => transaction((client) => record(client, ctx, event));

const PAGE_SIZE = 25;

async function list({ action, outcome, entityId, page = 1 }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };
  if (action) add('a.action = ?', action);
  if (outcome) add('a.outcome = ?', outcome);
  if (entityId) add('a.entity_id = ?', entityId);
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await query(`SELECT count(*)::int AS n FROM audit_logs a ${filter}`, params);
  const { rows } = await query(
    `SELECT a.id, a.occurred_at, a.actor_role, a.action, a.entity_type, a.entity_id, a.outcome,
            a.request_id, a.details, u.full_name AS actor_name, app.case_number
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       LEFT JOIN applications app ON a.entity_type = 'application' AND app.id::text = a.entity_id
             AND app.submitted_at IS NOT NULL -- drafts are private to the applicant
       ${filter}
      ORDER BY a.id DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, params);
  return {
    items: rows.map((r) => ({
      id: r.id, occurredAt: r.occurred_at, actorName: r.actor_name, actorRole: r.actor_role,
      action: r.action, entityType: r.entity_type, entityId: r.entity_id, caseNumber: r.case_number,
      outcome: r.outcome, requestId: r.request_id, details: r.details,
    })),
    page, pageSize: PAGE_SIZE, total: total.rows[0].n,
  };
}

/** Recomputes the whole chain in batches. */
async function verify() {
  let checked = 0;
  let lastId = 0;
  let lastHash = GENESIS;
  for (;;) {
    const { rows } = await query('SELECT * FROM audit_logs WHERE id > $1 ORDER BY id LIMIT 1000', [lastId]);
    if (!rows.length) return { valid: true, checked, brokenAtId: null };
    const result = verifyRows(rows, config.auditHmacKey, lastHash);
    if (!result.valid) return { valid: false, checked, brokenAtId: result.brokenAtId };
    checked += rows.length;
    lastId = rows.at(-1).id;
    lastHash = result.lastHash;
  }
}

module.exports = { record, recordAlone, list, verify };
