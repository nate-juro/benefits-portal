'use strict';

const { pool, newUser, newCase, answers } = require('./helpers');

let dana;
let marcus;
beforeAll(async () => {
  dana = await newUser('caseworker');
  marcus = await newUser('caseworker');
});

test('a full case: claim, ask for information, resubmit, approve', async () => {
  const { id, owner } = await newCase();
  await dana.post(`/cases/${id}/claim`).expect(200);
  await dana.post(`/cases/${id}/notes`, { body: 'INTERNAL ONLY' }).expect(201);
  await dana.post(`/cases/${id}/status`, { status: 'info_requested', message: 'Please confirm your income.' }).expect(200);

  await owner.put(`/applications/${id}`, answers({ monthlyIncomeCents: 120000, contentVersion: 2 })).expect(200);
  const { body: back } = await owner.post(`/applications/${id}/submit`).expect(200);
  expect(back.status).toBe('in_review'); // returns to the same caseworker

  await dana.post(`/cases/${id}/status`, { status: 'approved', message: 'You qualify for this program.' }).expect(200);
  const { body: seen } = await owner.get(`/applications/${id}`).expect(200);
  expect(seen.status).toBe('approved');
  expect(seen.history.at(-1).message).toBe('You qualify for this program.');
  // Applicants see neither internal notes nor which caseworker acted.
  expect(JSON.stringify(seen)).not.toMatch(/INTERNAL ONLY|Test caseworker/);
  await dana.post(`/cases/${id}/status`, { status: 'denied', message: 'Changed my mind.' }).expect(409);
});

test('only the assigned caseworker can act on a case', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  await marcus.get(`/cases/${id}`).expect(200);
  await marcus.post(`/cases/${id}/claim`).expect(409);
  await marcus.post(`/cases/${id}/release`).expect(403);
  await marcus.post(`/cases/${id}/notes`, { body: 'Hello' }).expect(403);
  await marcus.post(`/cases/${id}/status`, { status: 'approved', message: 'Looks fine.' }).expect(403);
  await marcus.post(`/cases/${id}/reveal-ssn`, { reason: 'Curious about it' }).expect(403);
  await marcus.post(`/cases/${id}/summaries`).expect(403);
});

test('when two caseworkers claim at once, exactly one wins', async () => {
  const { id } = await newCase();
  const results = await Promise.all([dana.post(`/cases/${id}/claim`), marcus.post(`/cases/${id}/claim`)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
});

test('showing an SSN needs a reason and leaves an audit entry without the number', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  expect(JSON.stringify((await dana.get(`/cases/${id}`)).body)).not.toContain('000-11-2222');
  await dana.post(`/cases/${id}/reveal-ssn`, {}).expect(400);
  const { body } = await dana.post(`/cases/${id}/reveal-ssn`, { reason: 'Matching a paper form' }).expect(200);
  expect(body.ssn).toBe('000-11-2222');
  const { rows } = await pool.query(`SELECT * FROM audit_logs WHERE entity_id = $1 AND action = 'case.reveal_ssn'`, [id]);
  expect(rows).toHaveLength(1);
  expect(rows[0].details).toEqual({ reason: 'Matching a paper form' });
});

test('filters, search and paging treat input as data', async () => {
  await dana.get(`/cases?q=${encodeURIComponent(`' OR 1=1 --`)}`).expect(200).expect((r) => expect(r.body.total).toBe(0));
  await dana.get('/cases?q=%25').expect(200).expect((r) => expect(r.body.total).toBe(0));
  await dana.get('/cases?q=taylor%20quill').expect(200).expect((r) => expect(r.body.total).toBeGreaterThan(0));
  await dana.get('/cases?status=draft').expect(400);
  await dana.get('/cases?page=0').expect(400);
  const mine = await dana.get('/cases?assigned=me&status=in_review').expect(200);
  expect(mine.body.items.every((c) => c.assignedToMe && c.status === 'in_review')).toBe(true);
});
