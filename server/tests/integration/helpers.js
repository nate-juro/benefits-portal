'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const { pool, transaction } = require('../../src/db');
const { createUser } = require('../../src/services/auth');

const app = createApp();
const PASSWORD = 'river otter lamp post';
let counter = 0;

/** A signed-in API client that keeps its cookie and sends its CSRF token. */
async function signIn(email, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password }).expect(200);
  const send = (method) => (path, body) => agent[method](`/api${path}`).set('X-CSRF-Token', res.body.csrfToken).send(body);
  return {
    agent, user: res.body.user, csrf: res.body.csrfToken, email,
    get: (path) => agent.get(`/api${path}`), post: send('post'), put: send('put'),
  };
}

async function newUser(role = 'applicant') {
  counter += 1;
  const email = `user${process.pid}x${Date.now()}x${counter}@example.com`;
  await transaction((client) => createUser(client, { email, password: PASSWORD, fullName: `Test ${role}`, role }));
  return signIn(email);
}

const answers = (overrides = {}) => ({
  program: 'food', firstName: 'Taylor', lastName: 'Quill', dateOfBirth: '1990-05-01', ssn: '000-11-2222',
  phone: '217-555-0150', address: '1 Test Way', city: 'Cedar Valley', zip: '00001', employmentStatus: 'employed',
  monthlyIncomeCents: 150000, monthlyExpensesCents: 160000, circumstances: 'My hours were cut.',
  householdMembers: [{ fullName: 'Kit Quill', relationship: 'child', birthYear: 2018 }], contentVersion: 1, ...overrides,
});

/** Creates an application and moves it as far as asked. */
async function newCase({ applicant, caseworker, status = 'submitted' } = {}) {
  const owner = applicant || await newUser();
  const { body: { id } } = await owner.post('/applications', { program: 'food' }).expect(201);
  if (status !== 'draft') {
    await owner.put(`/applications/${id}`, answers()).expect(200);
    await owner.post(`/applications/${id}/submit`).expect(200);
  }
  if (status === 'in_review') await caseworker.post(`/cases/${id}/claim`).expect(200);
  return { id, owner };
}

afterAll(() => pool.end());

module.exports = { app, request, pool, PASSWORD, signIn, newUser, newCase, answers };
