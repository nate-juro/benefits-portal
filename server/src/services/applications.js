'use strict';

const { query, transaction } = require('../db');
const { encryptField, decryptField, maskSsn } = require('../lib/crypto');
const { badRequest, conflict, forbidden, notFound } = require('../lib/errors');
const { EDITABLE, checkTransition } = require('../lib/workflow');
const { screenIncome } = require('../lib/screening');
const schemas = require('../lib/schemas');
const audit = require('./audit');

const ENCRYPTED = { ssn: 'ssn_enc', dateOfBirth: 'date_of_birth_enc', phone: 'phone_enc', address: 'address_enc' };
const PLAIN = {
  program: 'program', firstName: 'first_name', lastName: 'last_name', city: 'city', zip: 'zip',
  employmentStatus: 'employment_status', monthlyIncomeCents: 'monthly_income_cents',
  monthlyExpensesCents: 'monthly_expenses_cents', circumstances: 'circumstances',
};

const decrypt = (row, field) => decryptField(row[ENCRYPTED[field]], `${row.id}:${field}`);
const encrypt = (id, field, value) => encryptField(value, `${id}:${field}`);

async function getMembers(client, id) {
  const { rows } = await client.query(
    'SELECT full_name, relationship, birth_year FROM household_members WHERE application_id = $1 ORDER BY position', [id]);
  return rows.map((r) => ({ fullName: r.full_name, relationship: r.relationship, birthYear: r.birth_year }));
}

/** Applicants see that a caseworker acted, but not which one. */
async function getHistory(client, id, { staff }) {
  const { rows } = await client.query(
    `SELECT h.from_status, h.to_status, h.message, h.created_at, u.role, u.full_name
       FROM status_history h JOIN users u ON u.id = h.changed_by
      WHERE h.application_id = $1 ORDER BY h.id`, [id]);
  return rows.map((r) => ({
    from: r.from_status, to: r.to_status, message: r.message, at: r.created_at,
    byRole: r.role, ...(staff && { byName: r.full_name }),
  }));
}

const listItem = (row) => ({
  id: row.id, caseNumber: row.case_number, program: row.program, status: row.status,
  submittedAt: row.submitted_at, updatedAt: row.updated_at,
});

/** The full record. The SSN is always masked here; only revealSsn() returns it. */
async function toDetail(client, row, { staff = false } = {}) {
  const householdMembers = await getMembers(client, row.id);
  const history = await getHistory(client, row.id, { staff });
  return {
    ...listItem(row),
    ...Object.fromEntries(Object.entries(PLAIN).map(([key, column]) => [key, row[column]])),
    dateOfBirth: decrypt(row, 'dateOfBirth'),
    phone: decrypt(row, 'phone'),
    address: decrypt(row, 'address'),
    ssnMasked: maskSsn(decrypt(row, 'ssn')),
    householdMembers,
    householdSize: householdMembers.length + 1,
    contentVersion: row.content_version,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    history,
  };
}

// ---------- Shared helpers ----------

/** Loads one of the applicant's own applications. Someone else's looks exactly like a missing one. */
async function loadOwn(client, ctx, id, { lock = false } = {}) {
  const { rows } = await client.query(
    `SELECT * FROM applications WHERE id = $1 AND applicant_id = $2 ${lock ? 'FOR UPDATE' : ''}`, [id, ctx.user.id]);
  if (rows.length) return rows[0];
  throw notFound('We could not find that application.').denied(id); // audited by the error handler
}

/** Loads a case for a caseworker. Drafts stay private to the applicant until submitted. */
async function loadCase(client, id, { lock = false } = {}) {
  const { rows } = await client.query(
    `SELECT * FROM applications WHERE id = $1 AND submitted_at IS NOT NULL ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!rows.length) throw notFound('We could not find that case.');
  return rows[0];
}

function requireAssigned(ctx, row) {
  if (row.assigned_to !== ctx.user.id) throw forbidden('Assign this case to yourself first.').denied(row.id);
}

async function transition(client, ctx, row, to, { message = null, set = {} } = {}) {
  const check = checkTransition({
    from: row.status, to, role: ctx.user.role, isAssigned: row.assigned_to === ctx.user.id, message,
  });
  if (!check.ok) {
    if (check.reason === 'not_assigned') throw forbidden('Assign this case to yourself first.').denied(row.id);
    if (check.reason === 'message_required') throw badRequest('Enter a message for the applicant.', { message: 'Enter a message for the applicant.' });
    throw conflict('That change is not allowed at this stage. Reload the page to see the current status.');
  }
  const columns = { status: to, ...set };
  const keys = Object.keys(columns); // keys come from this file only, never from a request
  await client.query(
    `UPDATE applications SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`,
    [row.id, ...Object.values(columns)]);
  await client.query(
    `INSERT INTO status_history (application_id, from_status, to_status, changed_by, message)
     VALUES ($1, $2, $3, $4, $5)`, [row.id, row.status, to, ctx.user.id, message]);
  await audit.record(client, ctx, {
    action: 'application.status', entityType: 'application', entityId: row.id, details: { from: row.status, to },
  });
}

// ---------- Applicant ----------

async function listOwn(ctx) {
  const { rows } = await query('SELECT * FROM applications WHERE applicant_id = $1 ORDER BY created_at DESC', [ctx.user.id]);
  return rows.map(listItem);
}

async function getOwn(ctx, id) {
  return transaction(async (client) => toDetail(client, await loadOwn(client, ctx, id)));
}

async function create(ctx, { program }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO applications (applicant_id, program) VALUES ($1, $2) RETURNING *', [ctx.user.id, program]);
    await audit.record(client, ctx, {
      action: 'application.create', entityType: 'application', entityId: rows[0].id, details: { program } });
    return toDetail(client, rows[0]);
  });
}

async function save(ctx, id, input) {
  return transaction(async (client) => {
    const row = await loadOwn(client, ctx, id, { lock: true });
    if (!EDITABLE.includes(row.status)) throw conflict('This application can no longer be edited.');
    if (input.contentVersion !== row.content_version) {
      throw conflict('This application was changed in another window. Reload the page to see the latest version.');
    }
    const set = {};
    for (const [field, column] of Object.entries(PLAIN)) set[column] = input[field] ?? null;
    for (const [field, column] of Object.entries(ENCRYPTED)) {
      // The form never receives the full SSN back, so a missing value means "keep what is on file".
      if (field === 'ssn' && !input.ssn) continue;
      set[column] = encrypt(id, field, input[field]);
    }
    const keys = Object.keys(set);
    await client.query(
      `UPDATE applications SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')},
         content_version = content_version + 1, updated_at = now() WHERE id = $1`, [id, ...Object.values(set)]);
    await client.query('DELETE FROM household_members WHERE application_id = $1', [id]);
    for (const [position, m] of input.householdMembers.entries()) {
      await client.query(
        `INSERT INTO household_members (application_id, position, full_name, relationship, birth_year)
         VALUES ($1, $2, $3, $4, $5)`, [id, position, m.fullName, m.relationship, m.birthYear]);
    }
    await audit.record(client, ctx, {
      action: 'application.edit', entityType: 'application', entityId: id,
      details: { contentVersion: row.content_version + 1 } });
    return toDetail(client, await loadOwn(client, ctx, id));
  });
}

/** Submits a draft, or sends a corrected application back to the caseworker who asked for changes. */
async function submit(ctx, id) {
  return transaction(async (client) => {
    const row = await loadOwn(client, ctx, id, { lock: true });
    const detail = await toDetail(client, row);
    const result = schemas.submitApplication.safeParse({ ...detail, ssn: decrypt(row, 'ssn') });
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
      throw badRequest('Some answers are missing or need fixing before you can submit.', fields);
    }
    const to = row.status === 'info_requested' ? 'in_review' : 'submitted';
    await transition(client, ctx, row, to, { set: row.submitted_at ? {} : { submitted_at: new Date() } });
    return toDetail(client, await loadOwn(client, ctx, id));
  });
}

async function withdraw(ctx, id) {
  return transaction(async (client) => {
    const row = await loadOwn(client, ctx, id, { lock: true });
    await transition(client, ctx, row, 'withdrawn');
    return toDetail(client, await loadOwn(client, ctx, id));
  });
}

// ---------- Caseworker ----------

const PAGE_SIZE = 10;

async function listCases(ctx, { status, program, assigned, q, page }) {
  const where = ['a.submitted_at IS NOT NULL'];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (status) add('a.status = ?', status);
  if (program) add('a.program = ?', program);
  if (assigned === 'me') add('a.assigned_to = ?', ctx.user.id);
  if (assigned === 'none') where.push('a.assigned_to IS NULL');
  if (q) {
    add(`(a.case_number ILIKE ? OR a.first_name || ' ' || a.last_name ILIKE ?)`,
      `%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const filter = where.join(' AND ');
  const total = await query(`SELECT count(*)::int AS n FROM applications a WHERE ${filter}`, params);
  const { rows } = await query(
    `SELECT a.*, u.full_name AS assignee FROM applications a LEFT JOIN users u ON u.id = a.assigned_to
      WHERE ${filter} ORDER BY a.submitted_at, a.id LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, params);
  return {
    items: rows.map((r) => ({
      ...listItem(r), applicantName: `${r.first_name} ${r.last_name}`, assigneeName: r.assignee,
      assignedToMe: r.assigned_to === ctx.user.id,
    })),
    page, pageSize: PAGE_SIZE, total: total.rows[0].n,
  };
}

async function caseStats(ctx) {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE status = 'submitted')::int AS waiting,
            count(*) FILTER (WHERE status = 'in_review' AND assigned_to = $1)::int AS "myReviews",
            count(*) FILTER (WHERE status = 'info_requested' AND assigned_to = $1)::int AS "myInfoRequests",
            count(*) FILTER (WHERE status IN ('approved', 'denied'))::int AS decided
       FROM applications WHERE submitted_at IS NOT NULL`, [ctx.user.id]);
  return rows[0];
}

async function getNotes(client, id) {
  const { rows } = await client.query(
    `SELECT n.id, n.body, n.created_at, u.full_name FROM case_notes n JOIN users u ON u.id = n.author_id
      WHERE n.application_id = $1 ORDER BY n.created_at DESC`, [id]);
  return rows.map((r) => ({ id: r.id, body: r.body, authorName: r.full_name, createdAt: r.created_at }));
}

async function toCase(client, ctx, row) {
  const detail = await toDetail(client, row, { staff: true });
  const assignee = row.assigned_to &&
    (await client.query('SELECT full_name FROM users WHERE id = $1', [row.assigned_to])).rows[0].full_name;
  return {
    ...detail,
    assigneeName: assignee || null,
    assignedToMe: row.assigned_to === ctx.user.id,
    screening: screenIncome(detail),
    notes: await getNotes(client, row.id),
  };
}

async function getCase(ctx, id) {
  return transaction(async (client) => {
    const row = await loadCase(client, id);
    await audit.record(client, ctx, { action: 'case.view', entityType: 'application', entityId: id });
    return toCase(client, ctx, row);
  });
}

/** Locks a case, runs `change`, and returns the updated case. */
async function updateCase(ctx, id, change) {
  return transaction(async (client) => {
    await change(client, await loadCase(client, id, { lock: true }));
    return toCase(client, ctx, await loadCase(client, id));
  });
}

const claim = (ctx, id) => updateCase(ctx, id, (client, row) =>
  transition(client, ctx, row, 'in_review', { set: { assigned_to: ctx.user.id } }));

const release = (ctx, id) => updateCase(ctx, id, (client, row) =>
  transition(client, ctx, row, 'submitted', { set: { assigned_to: null } }));

const changeStatus = (ctx, id, { status, message }) => updateCase(ctx, id, (client, row) =>
  transition(client, ctx, row, status, {
    message, set: ['approved', 'denied'].includes(status) ? { decided_at: new Date() } : {},
  }));

const addNote = (ctx, id, { body }) => updateCase(ctx, id, async (client, row) => {
  requireAssigned(ctx, row);
  const { rows } = await client.query(
    'INSERT INTO case_notes (application_id, author_id, body) VALUES ($1, $2, $3) RETURNING id', [id, ctx.user.id, body]);
  await audit.record(client, ctx, {
    action: 'case.note', entityType: 'application', entityId: id, details: { noteId: rows[0].id } });
});

/** The only path that returns a full SSN: assigned caseworker, stated reason, always audited. */
async function revealSsn(ctx, id, { reason }) {
  return transaction(async (client) => {
    const row = await loadCase(client, id);
    requireAssigned(ctx, row);
    // The reason is typed by staff for the audit trail, so it is stored on purpose.
    await audit.record(client, ctx, {
      action: 'case.reveal_ssn', entityType: 'application', entityId: id, details: { reason } });
    return { ssn: decrypt(row, 'ssn') };
  });
}

module.exports = {
  listOwn, getOwn, create, save, submit, withdraw,
  listCases, caseStats, getCase, claim, release, changeStatus, addNote, revealSsn,
  loadCase, requireAssigned, toDetail,
};
