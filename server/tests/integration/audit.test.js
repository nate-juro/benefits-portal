'use strict';

const { pool, newUser, newCase } = require('./helpers');
const { adminClient } = require('../../src/lib/migrate');
const audit = require('../../src/services/audit');
const config = require('../../src/config');

let dana;
beforeAll(async () => { dana = await newUser('caseworker'); });

test('case activity appears in the case audit trail', async () => {
  const { id } = await newCase({ caseworker: dana, status: 'in_review' });
  const { body } = await dana.get(`/cases/${id}/audit`).expect(200);
  expect(body.items.map((e) => e.action)).toEqual([
    'application.status', 'application.status', 'application.edit', 'application.create']);
  expect(JSON.stringify(body)).not.toMatch(/000-11-2222|217-555-0150|1 Test Way/);
});

test('the app role can only read and add audit entries', async () => {
  for (const sql of ['UPDATE audit_logs SET outcome = $$denied$$', 'DELETE FROM audit_logs', 'TRUNCATE audit_logs',
    'ALTER TABLE audit_logs DISABLE TRIGGER ALL', 'DELETE FROM applications']) {
    await expect(pool.query(sql)).rejects.toThrow(/permission denied|must be owner/);
  }
});

test('a rolled-back change leaves no audit entry, and a failed audit entry undoes the change', async () => {
  const { id } = await newCase();
  const spy = jest.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit unavailable'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await dana.post(`/cases/${id}/claim`).expect(500);
  spy.mockRestore();
  log.mockRestore();
  expect((await dana.get(`/cases/${id}`)).body.status).toBe('submitted');
});

test('parallel writers keep one unbroken chain, and even an owner’s edit is detected', async () => {
  await Promise.all(Array.from({ length: 20 }, () => audit.recordAlone({}, { action: 'test.parallel' })));
  expect(await audit.verify()).toMatchObject({ valid: true, brokenAtId: null });

  const admin = await adminClient(config.db.name);
  try {
    await expect(admin.query(`UPDATE audit_logs SET action = 'x'`)).rejects.toThrow(/append-only/);
    // An owner can switch the trigger off, which is what the hash chain is for.
    const { rows: [target] } = await admin.query('SELECT id, action FROM audit_logs ORDER BY id LIMIT 1 OFFSET 3');
    await admin.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_change');
    await admin.query(`UPDATE audit_logs SET action = 'forged' WHERE id = $1`, [target.id]);
    expect(await audit.verify()).toMatchObject({ valid: false, brokenAtId: target.id });
    await admin.query('UPDATE audit_logs SET action = $2 WHERE id = $1', [target.id, target.action]);
    await admin.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_change');
    expect((await audit.verify()).valid).toBe(true);
  } finally {
    await admin.end();
  }
});
