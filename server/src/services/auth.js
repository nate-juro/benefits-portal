'use strict';

const config = require('../config');
const { query, transaction } = require('../db');
const { hashPassword, verifyPassword, randomToken, sha256 } = require('../lib/crypto');
const { conflict, unauthorized } = require('../lib/errors');
const audit = require('./audit');

const toUser = (row) => ({ id: row.id, email: row.email, fullName: row.full_name, role: row.role });

async function createSession(client, userId) {
  const token = randomToken();
  const csrfToken = randomToken();
  await client.query('DELETE FROM sessions WHERE expires_at < now()');
  await client.query(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(hours => $4))`,
    [sha256(token), userId, csrfToken, config.session.maxHours]);
  return { token, csrfToken };
}

async function createUser(client, { email, password, fullName, role }) {
  const { rows } = await client.query(
    `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (lower(email)) DO NOTHING RETURNING *`,
    [email, await hashPassword(password), fullName, role]);
  if (!rows.length) throw conflict('We could not create an account with that email address.');
  return toUser(rows[0]);
}

/** Public sign-up only ever creates applicants. Caseworkers are created by the seed script. */
async function register(ctx, input) {
  return transaction(async (client) => {
    const user = await createUser(client, { ...input, role: 'applicant' });
    const session = await createSession(client, user.id);
    await audit.record(client, { ...ctx, user }, { action: 'auth.register', entityType: 'user', entityId: user.id });
    return { user, ...session };
  });
}

let dummyHash;
const LOGIN_FAILED = 'The email or password is not right. After 5 failed tries, an account is locked for 15 minutes.';

async function login(ctx, { email, password }) {
  const { rows } = await query(
    'SELECT *, coalesce(locked_until > now(), false) AS locked FROM users WHERE lower(email) = $1', [email]);
  const row = rows[0];
  // Do the same amount of work for unknown accounts, so timing does not reveal who is registered.
  dummyHash ??= await hashPassword(randomToken());
  const matches = await verifyPassword(password, row?.password_hash ?? dummyHash);

  if (!row || row.locked || !matches) {
    await transaction(async (client) => {
      let lockedNow = false;
      if (row && !row.locked) {
        const updated = await client.query(
          `UPDATE users SET
             locked_until = CASE WHEN failed_logins + 1 >= $2 THEN now() + make_interval(mins => $3) END,
             failed_logins = CASE WHEN failed_logins + 1 >= $2 THEN 0 ELSE failed_logins + 1 END
           WHERE id = $1 RETURNING locked_until`,
          [row.id, config.lockout.attempts, config.lockout.minutes]);
        lockedNow = Boolean(updated.rows[0].locked_until);
      }
      // The typed email is not logged: people sometimes type a password into that box.
      await audit.record(client, { ...ctx, user: row && toUser(row) }, {
        action: 'auth.login', entityType: 'user', entityId: row?.id ?? null, outcome: 'failure',
        details: { reason: !row ? 'unknown_account' : row.locked ? 'locked' : 'bad_password', lockedNow },
      });
    });
    throw unauthorized(LOGIN_FAILED);
  }

  return transaction(async (client) => {
    const user = toUser(row);
    await client.query('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [user.id]);
    const session = await createSession(client, user.id);
    await audit.record(client, { ...ctx, user }, { action: 'auth.login', entityType: 'user', entityId: user.id });
    return { user, ...session };
  });
}

/** Returns the session for a cookie value, or null if it is missing, idle too long or expired. */
async function findSession(token) {
  const tokenHash = sha256(token);
  const { rows } = await query(
    `UPDATE sessions s SET last_seen_at = now()
       FROM users u
      WHERE s.token_hash = $1 AND u.id = s.user_id
        AND s.expires_at > now() AND s.last_seen_at > now() - make_interval(mins => $2)
      RETURNING u.*, s.csrf_token`,
    [tokenHash, config.session.idleMinutes]);
  if (!rows.length) return null;
  return { user: toUser(rows[0]), csrfToken: rows[0].csrf_token, tokenHash };
}

async function logout(ctx, tokenHash) {
  await transaction(async (client) => {
    await client.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    await audit.record(client, ctx, { action: 'auth.logout', entityType: 'user', entityId: ctx.user.id });
  });
}

module.exports = { createUser, register, login, findSession, logout };
