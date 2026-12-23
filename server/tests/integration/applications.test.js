'use strict';

const { app, request, pool, newUser, newCase, answers } = require('./helpers');

let owner;
let worker;
beforeAll(async () => {
  owner = await newUser();
  worker = await newUser('caseworker');
});

test('an applicant can save, submit and read back an application', async () => {
  const { body: created } = await owner.post('/applications', { program: 'food' }).expect(201);
  expect(created).toMatchObject({ status: 'draft', caseNumber: expect.stringMatching(/^CV-\d{6}$/) });

  const { body: early } = await owner.post(`/applications/${created.id}/submit`).expect(400);
  expect(early.error.fields).toMatchObject({ firstName: expect.any(String), ssn: expect.any(String) });

  const { body: saved } = await owner.put(`/applications/${created.id}`, answers()).expect(200);
  expect(saved).toMatchObject({ householdSize: 2, ssnMasked: '***-**-2222', phone: '217-555-0150', contentVersion: 2 });
  expect(JSON.stringify(saved)).not.toContain('000-11-2222');

  // Saving with no SSN keeps the one on file.
  await owner.put(`/applications/${created.id}`, answers({ ssn: null, contentVersion: 2 })).expect(200);
  const { body: submitted } = await owner.post(`/applications/${created.id}/submit`).expect(200);
  expect(submitted).toMatchObject({ status: 'submitted', ssnMasked: '***-**-2222' });

  await owner.put(`/applications/${created.id}`, answers({ contentVersion: 3 })).expect(409);
  await owner.post(`/applications/${created.id}/submit`).expect(409);
});

test('sensitive fields are ciphertext in the database', async () => {
  const { id } = await newCase({ applicant: owner });
  const { rows } = await pool.query('SELECT * FROM applications WHERE id = $1', [id]);
  const raw = JSON.stringify(rows[0]);
  for (const secret of ['000-11-2222', '1990-05-01', '217-555-0150', '1 Test Way']) expect(raw).not.toContain(secret);
  expect(rows[0].ssn_enc).toMatch(/^v1:/);
});

test('a stale save is refused, so two open tabs cannot overwrite each other', async () => {
  const { id } = await newCase({ applicant: owner, status: 'draft' });
  await owner.put(`/applications/${id}`, answers()).expect(200);
  await owner.put(`/applications/${id}`, answers({ city: 'Elsewhere' })).expect(409);
});

test('someone else’s application looks missing, and the attempt is audited', async () => {
  const { id } = await newCase({ applicant: owner, status: 'draft' });
  const other = await newUser();
  const theirs = await other.get(`/applications/${id}`).expect(404);
  const missing = await other.get('/applications/00000000-0000-4000-8000-000000000000').expect(404);
  expect(theirs.body).toEqual(missing.body);
  await other.put(`/applications/${id}`, answers()).expect(404);
  await other.post(`/applications/${id}/submit`).expect(404);
  await other.post(`/applications/${id}/withdraw`).expect(404);
  await other.get('/applications/not-a-uuid').expect(404);
  const { rows } = await pool.query(
    `SELECT 1 FROM audit_logs WHERE entity_id = $1 AND actor_id = $2 AND outcome = 'denied'`, [id, other.user.id]);
  expect(rows).toHaveLength(4);
});

test.each([
  ['GET', '/cases'], ['GET', '/cases/stats'], ['GET', '/audit'], ['GET', '/audit/verify'],
])('%s %s is for caseworkers only', async (_, path) => {
  await request(app).get(`/api${path}`).expect(401);
  await owner.get(path).expect(403);
  await worker.get(path).expect(200);
});

test('caseworkers cannot use applicant endpoints or see drafts', async () => {
  const { id } = await newCase({ applicant: owner, status: 'draft' });
  await worker.get('/applications').expect(403);
  await worker.get(`/cases/${id}`).expect(404);
});

test('withdrawn applications are final', async () => {
  const { id } = await newCase({ applicant: owner });
  await owner.post(`/applications/${id}/withdraw`).expect(200);
  await owner.post(`/applications/${id}/withdraw`).expect(409);
  await worker.post(`/cases/${id}/claim`).expect(409);
});
