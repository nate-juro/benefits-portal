'use strict';

const { app, request, pool, PASSWORD, newUser } = require('./helpers');

const post = (path, body) => request(app).post(`/api${path}`).send(body);

test('registration creates an applicant, even if the request asks for more', async () => {
  const res = await post('/auth/register',
    { fullName: 'New Person', email: 'NEW.person@example.com', password: PASSWORD, role: 'caseworker' }).expect(201);
  expect(res.body.user).toMatchObject({ role: 'applicant', email: 'new.person@example.com' });
  expect(JSON.stringify(res.body)).not.toMatch(/hash|scrypt/);
  const cookie = res.headers['set-cookie'][0];
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
});

test('the database never holds a usable password or session token', async () => {
  const user = await newUser();
  const { rows: [row] } = await pool.query('SELECT * FROM users WHERE id = $1', [user.user.id]);
  expect(row.password_hash).toMatch(/^scrypt\$/);
  const { rows: [session] } = await pool.query('SELECT * FROM sessions WHERE user_id = $1', [user.user.id]);
  expect(session.token_hash).toMatch(/^[0-9a-f]{64}$/);
});

test('wrong password and unknown account give the same answer', async () => {
  const user = await newUser();
  const wrong = await post('/auth/login', { email: user.email, password: 'not the password' }).expect(401);
  const unknown = await post('/auth/login', { email: 'nobody@example.com', password: 'not the password' }).expect(401);
  expect(wrong.body).toEqual(unknown.body);
});

test('five failures lock the account, even for the right password, and the lock is audited', async () => {
  const user = await newUser();
  for (let i = 0; i < 5; i += 1) await post('/auth/login', { email: user.email, password: 'wrong wrong wrong' }).expect(401);
  await post('/auth/login', { email: user.email, password: PASSWORD }).expect(401);
  const { rows } = await pool.query(
    `SELECT details FROM audit_logs WHERE actor_id = $1 AND action = 'auth.login' AND outcome = 'failure' ORDER BY id`, [user.user.id]);
  expect(rows.map((r) => r.details.reason)).toEqual([...Array(5).fill('bad_password'), 'locked']);
  expect(rows[4].details.lockedNow).toBe(true);

  await pool.query(`UPDATE users SET locked_until = now() - interval '1 second' WHERE id = $1`, [user.user.id]);
  await post('/auth/login', { email: user.email, password: PASSWORD }).expect(200);
});

test('writes need a CSRF token and an expected origin', async () => {
  const user = await newUser();
  await user.agent.post('/api/applications').send({ program: 'food' }).expect(403);
  await user.agent.post('/api/applications').set('X-CSRF-Token', 'guess').send({ program: 'food' }).expect(403);
  await user.post('/applications', { program: 'food' }).set('Origin', 'https://evil.example').expect(403);
  await user.post('/applications', { program: 'food' }).set('Origin', 'http://localhost:3000').expect(201);
  await post('/auth/login', { email: user.email, password: PASSWORD }).set('Origin', 'https://evil.example').expect(403);
});

test('sessions end on sign-out, when idle, and at the time limit', async () => {
  const out = await newUser();
  await out.post('/auth/logout').expect(204);
  await out.get('/auth/me').expect(401);

  const idle = await newUser();
  await pool.query(`UPDATE sessions SET last_seen_at = now() - interval '16 minutes' WHERE user_id = $1`, [idle.user.id]);
  await idle.get('/auth/me').expect(401);

  const old = await newUser();
  await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [old.user.id]);
  await old.get('/auth/me').expect(401);
});

test('responses carry security headers and are never cached', async () => {
  const res = await request(app).get('/api/health').expect(200);
  expect(res.headers['content-security-policy']).toContain("default-src 'self'");
  expect(res.headers['content-security-policy']).not.toContain('unsafe');
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.headers['x-powered-by']).toBeUndefined();
});

test('malformed JSON is a clear 400, not a crash', async () => {
  const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops').expect(400);
  expect(res.body.error.code).toBe('invalid_request');
});
