'use strict';

const config = require('../../config');
const { transaction, query } = require('../../db');
const { AppError, conflict, notFound } = require('../../lib/errors');
const { containsIdentifier } = require('../../lib/redact');
const { summaryContent } = require('../../lib/schemas');
const audit = require('../audit');
const applications = require('../applications');
const { buildFacts } = require('./facts');

const providers = { mock: require('./mock'), claude: require('./claude') };

const DECISION_LANGUAGE = /\b(should|recommend\w*|must)\b[^.]{0,60}\b(approv|den(y|ied|ial)|reject)|\b(is|are|appears?|seems?|likely) (not )?(in)?eligible\b/i;

/** Things the reviewer should look at first. A warning does not block review; it directs it. */
function findWarnings(summary) {
  const text = Object.values(summary).flat().join('\n');
  const warnings = [];
  if (DECISION_LANGUAGE.test(text)) warnings.push('This draft may suggest a decision. Decisions belong to the caseworker.');
  if (containsIdentifier(text)) warnings.push('This draft may contain a personal identifier. Remove it before approving.');
  return warnings;
}

const toSummary = (row, currentVersion) => ({
  id: row.id, status: row.status, provider: row.provider, model: row.model, draft: row.draft,
  reviewed: row.reviewed, warnings: row.warnings, reviewNote: row.review_note,
  requestedByName: row.requested_by_name, reviewedByName: row.reviewed_by_name,
  createdAt: row.created_at, reviewedAt: row.reviewed_at,
  editedByReviewer: Boolean(row.reviewed) && JSON.stringify(row.reviewed) !== JSON.stringify(row.draft),
  outOfDate: row.content_version !== currentVersion,
});

async function list(id) {
  const { rows } = await query(
    `SELECT s.*, a.content_version AS current_version, r.full_name AS requested_by_name, v.full_name AS reviewed_by_name
       FROM ai_summaries s JOIN applications a ON a.id = s.application_id
       JOIN users r ON r.id = s.requested_by LEFT JOIN users v ON v.id = s.reviewed_by
      WHERE s.application_id = $1 ORDER BY s.created_at DESC`, [id]);
  return rows.map((row) => toSummary(row, row.current_version));
}

/** Loads a case the caller may summarize. */
async function loadForAi(client, ctx, id, options) {
  const row = await applications.loadCase(client, id, options);
  applications.requireAssigned(ctx, row);
  if (row.status !== 'in_review') throw conflict('Summaries are only available while a case is in review.');
  return row;
}

async function generate(ctx, id) {
  const { detail, version } = await transaction(async (client) => {
    const row = await loadForAi(client, ctx, id);
    return { detail: await applications.toDetail(client, row), version: row.content_version };
  });

  // The provider call runs outside any transaction, so a slow model never holds a row lock.
  const { provider: name } = config.ai;
  let result;
  try {
    result = await providers[name].summarize(buildFacts(detail));
    result.summary = summaryContent.parse(result.summary);
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', msg: 'summary failed', requestId: ctx.requestId, error: err.message }));
    await audit.recordAlone(ctx, {
      action: 'ai.generate', entityType: 'application', entityId: id, outcome: 'failure', details: { provider: name } });
    throw new AppError(502, 'ai_unavailable', 'The summary could not be created. Try again, or review the case without it.');
  }

  await transaction(async (client) => {
    await loadForAi(client, ctx, id, { lock: true });
    await client.query(
      `UPDATE ai_summaries SET status = 'rejected', review_note = 'Replaced by a newer draft.',
              reviewed_by = $2, reviewed_at = now()
        WHERE application_id = $1 AND status = 'pending_review'`, [id, ctx.user.id]);
    const { rows } = await client.query(
      `INSERT INTO ai_summaries (application_id, content_version, provider, model, draft, warnings, requested_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [id, version, name, result.model, JSON.stringify(result.summary),
        JSON.stringify(findWarnings(result.summary)), ctx.user.id]);
    await audit.record(client, ctx, {
      action: 'ai.generate', entityType: 'application', entityId: id,
      details: { summaryId: rows[0].id, provider: name, model: result.model } });
  });
  return list(id);
}

/** A person approves (with or without edits) or rejects the draft. Never changes the case status. */
async function review(ctx, id, summaryId, input) {
  await transaction(async (client) => {
    const row = await loadForAi(client, ctx, id, { lock: true });
    const { rows } = await client.query(
      'SELECT * FROM ai_summaries WHERE id = $1 AND application_id = $2 FOR UPDATE', [summaryId, id]);
    if (!rows.length) throw notFound('We could not find that summary.');
    if (rows[0].status !== 'pending_review') throw conflict('This summary has already been reviewed.');
    const approve = input.decision === 'approve';
    if (approve && rows[0].content_version !== row.content_version) {
      throw conflict('The application changed after this summary was written. Create a new one.');
    }
    await client.query(
      `UPDATE ai_summaries SET status = $2, reviewed = $3, review_note = $4, reviewed_by = $5, reviewed_at = now()
        WHERE id = $1`,
      [summaryId, approve ? 'approved' : 'rejected', approve ? JSON.stringify(input.content) : null,
        approve ? null : input.note, ctx.user.id]);
    await audit.record(client, ctx, {
      action: approve ? 'ai.approve' : 'ai.reject', entityType: 'application', entityId: id, details: { summaryId } });
  });
  return list(id);
}

module.exports = { generate, review, list, findWarnings };
