'use strict';

const { pool, newUser, newCase, answers } = require('./helpers');
const mock = require('../../src/services/ai/mock');

let dana;
beforeAll(async () => { dana = await newUser('caseworker'); });
afterEach(() => jest.restoreAllMocks());

const approve = (content) => ({ decision: 'approve', content, confirmedAccurate: true });

test('a draft stays pending until a person edits and approves it, and never moves the case', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  const { body } = await dana.post(`/cases/${id}/summaries`).expect(201);
  const [draft] = body.items;
  expect(draft).toMatchObject({ status: 'pending_review', reviewed: null, provider: 'mock' });
  expect(JSON.stringify(draft)).not.toMatch(/Taylor|Quill|Test Way/);

  const path = `/cases/${id}/summaries/${draft.id}/review`;
  await dana.post(path, { decision: 'approve', content: draft.draft }).expect(400); // no confirmation
  const edited = { ...draft.draft, overview: 'Corrected by a person.' };
  const { body: after } = await dana.post(path, approve(edited)).expect(200);
  expect(after.items[0]).toMatchObject({
    status: 'approved', editedByReviewer: true, reviewedByName: 'Test caseworker', reviewed: edited, draft: draft.draft });
  await dana.post(path, approve(edited)).expect(409);
  expect((await dana.get(`/cases/${id}`)).body.status).toBe('in_review');
});

test('a new draft replaces the pending one', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  await dana.post(`/cases/${id}/summaries`).expect(201);
  const { body } = await dana.post(`/cases/${id}/summaries`).expect(201);
  expect(body.items.map((s) => s.status)).toEqual(['pending_review', 'rejected']);
});

test('a draft cannot be approved after the application changes', async () => {
  const { id, owner } = await newCase({ caseworker: dana, status: 'in_review' });
  const { body } = await dana.post(`/cases/${id}/summaries`).expect(201);
  await dana.post(`/cases/${id}/status`, { status: 'info_requested', message: 'Please update your income.' }).expect(200);
  await owner.put(`/applications/${id}`, answers({ monthlyIncomeCents: 1, contentVersion: 2 })).expect(200);
  await owner.post(`/applications/${id}/submit`).expect(200);
  const { body: list } = await dana.get(`/cases/${id}/summaries`).expect(200);
  expect(list.items[0].outOfDate).toBe(true);
  await dana.post(`/cases/${id}/summaries/${list.items[0].id}/review`, approve(body.items[0].draft)).expect(409);
});

test('the database itself refuses an approval with no reviewer', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  await dana.post(`/cases/${id}/summaries`).expect(201);
  await expect(pool.query(`UPDATE ai_summaries SET status = 'approved' WHERE application_id = $1`, [id]))
    .rejects.toThrow(/approval_needs_a_person/);
});

test('a provider failure or bad output is reported, audited and saves nothing', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  jest.spyOn(mock, 'summarize').mockResolvedValueOnce({ model: 'x', summary: { overview: 5 } });
  await dana.post(`/cases/${id}/summaries`).expect(502);
  jest.spyOn(mock, 'summarize').mockRejectedValueOnce(new Error('secret upstream detail'));
  const { text } = await dana.post(`/cases/${id}/summaries`).expect(502);
  expect(text).not.toContain('secret upstream detail');
  expect((await dana.get(`/cases/${id}/summaries`)).body.items).toEqual([]);
  const { rows } = await pool.query(`SELECT outcome FROM audit_logs WHERE entity_id = $1 AND action = 'ai.generate'`, [id]);
  expect(rows).toEqual([{ outcome: 'failure' }, { outcome: 'failure' }]);
});
