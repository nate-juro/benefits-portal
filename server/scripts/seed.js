'use strict';

const config = require('../src/config');
const { pool, query, transaction } = require('../src/db');
const auth = require('../src/services/auth');
const applications = require('../src/services/applications');
const ai = require('../src/services/ai');
const { adminClient } = require('../src/lib/migrate');

// Every person, number and address here is invented.
const PEOPLE = [
  { key: 'dana', role: 'caseworker', fullName: 'Dana Whitfield', email: 'dana.caseworker@example.com' },
  { key: 'marcus', role: 'caseworker', fullName: 'Marcus Oyelaran', email: 'marcus.caseworker@example.com' },
  { key: 'alex', role: 'applicant', fullName: 'Alex Rivera', email: 'alex.applicant@example.com' },
  { key: 'priya', role: 'applicant', fullName: 'Priya Nandakumar', email: 'priya.applicant@example.com' },
  { key: 'sam', role: 'applicant', fullName: 'Sam Kowalski', email: 'sam.applicant@example.com' },
  { key: 'june', role: 'applicant', fullName: 'June Abernathy', email: 'june.applicant@example.com' },
];

const PROFILES = {
  alex: { firstName: 'Alex', lastName: 'Rivera', dateOfBirth: '1991-04-12', ssn: '000-12-3456', phone: '217-555-0111', address: '14 Juniper Lane', city: 'Cedar Valley', zip: '00001' },
  priya: { firstName: 'Priya', lastName: 'Nandakumar', dateOfBirth: '1986-09-30', ssn: '666-45-1188', phone: '217-555-0122', address: '802 Quarry Road, Apt 3', city: 'Cedar Valley', zip: '00001' },
  sam: { firstName: 'Sam', lastName: 'Kowalski', dateOfBirth: '1958-01-22', ssn: '000-77-9021', phone: '217-555-0133', address: '5 Mill Street', city: 'Harrow Creek', zip: '00002' },
  june: { firstName: 'June', lastName: 'Abernathy', dateOfBirth: '1979-11-03', ssn: '666-20-4410', phone: '217-555-0144', address: '39 Orchard Way', city: 'Harrow Creek', zip: '00002' },
};

const CASES = [
  { who: 'alex', program: 'food', daysAgo: 9, end: 'in_review', by: 'dana', summary: true,
    note: 'Called the applicant. They will bring a pay stub on Thursday.',
    employmentStatus: 'employed', monthlyIncomeCents: 184000, monthlyExpensesCents: 210000,
    circumstances: 'My hours at the garden center were cut from 38 to 22 a week in October. My daughter Mia started school this year and we are falling behind on groceries after rent. You can reach me at 217-555-0111.',
    householdMembers: [{ fullName: 'Mia Rivera', relationship: 'child', birthYear: 2020 }] },
  { who: 'priya', program: 'energy', daysAgo: 6, end: 'submitted',
    employmentStatus: 'self_employed', monthlyIncomeCents: 265000, monthlyExpensesCents: 240000,
    circumstances: 'I run a small tailoring business from home. Orders slow down in winter while the heating bill doubles. I would like help with the bills from December to March.',
    householdMembers: [{ fullName: 'Arun Nandakumar', relationship: 'spouse_partner', birthYear: 1984 }, { fullName: 'Leela Nandakumar', relationship: 'child', birthYear: 2015 }] },
  { who: 'sam', program: 'medical', daysAgo: 4, end: 'submitted',
    employmentStatus: 'retired', monthlyIncomeCents: 142000, monthlyExpensesCents: 138000,
    circumstances: 'I retired last spring and my new prescriptions cost more than I planned for. I live alone.', householdMembers: [] },
  { who: 'june', program: 'cash', daysAgo: 12, end: 'info_requested', by: 'dana',
    message: 'Please add the date your last job ended and list everyone who lives with you.',
    employmentStatus: 'unemployed', monthlyIncomeCents: 0, monthlyExpensesCents: 115000,
    circumstances: 'The print shop where I worked closed. I am looking for work and using savings for rent.', householdMembers: [] },
  { who: 'sam', program: 'energy', daysAgo: 30, end: 'approved', by: 'marcus',
    message: 'Approved for the winter season. You will get a letter with the start date.',
    employmentStatus: 'retired', monthlyIncomeCents: 142000, monthlyExpensesCents: 138000,
    circumstances: 'My furnace is old and my heating bills went up last winter.', householdMembers: [] },
  { who: 'priya', program: 'cash', daysAgo: 25, end: 'denied', by: 'marcus',
    message: 'Reported income is above the limit for this program. You can apply again if your income changes.',
    employmentStatus: 'self_employed', monthlyIncomeCents: 265000, monthlyExpensesCents: 240000,
    circumstances: 'Work has been slow and I need short-term help.',
    householdMembers: [{ fullName: 'Arun Nandakumar', relationship: 'spouse_partner', birthYear: 1984 }, { fullName: 'Leela Nandakumar', relationship: 'child', birthYear: 2015 }] },
  { who: 'june', program: 'food', daysAgo: 2, end: 'submitted',
    employmentStatus: 'unemployed', monthlyIncomeCents: 0, monthlyExpensesCents: 115000,
    circumstances: 'I lost my job at the print shop and need help with groceries while I look for work.', householdMembers: [] },
  { who: 'alex', program: 'energy', end: 'draft', circumstances: null, householdMembers: [] },
];

/** Matches history to the backdated submit dates. The app role cannot edit history, so the owner does it. */
async function backdateSubmissions() {
  const admin = await adminClient(config.db.name);
  try {
    await admin.query(`UPDATE status_history h SET created_at = a.submitted_at
      FROM applications a WHERE a.id = h.application_id AND h.from_status = 'draft'`);
  } finally {
    await admin.end();
  }
}

/** Uses the same services as the API, so demo data has real encryption, history and audit entries. */
async function seed() {
  if ((await query('SELECT 1 FROM users LIMIT 1')).rowCount) {
    console.log('Demo data is already there. Nothing changed.');
    return;
  }
  const ctx = {};
  for (const { key, ...person } of PEOPLE) {
    const user = await transaction((client) => auth.createUser(client, { ...person, password: config.demoPassword }));
    ctx[key] = { user, ip: 'seed', requestId: null };
  }
  for (const { who, program, daysAgo, end, by, message, note, summary, ...answers } of CASES) {
    const me = ctx[who];
    const { id, contentVersion } = await applications.create(me, { program });
    await applications.save(me, id, { program, ...PROFILES[who], ...answers, contentVersion });
    if (end === 'draft') continue;
    await applications.submit(me, id);
    await query(`UPDATE applications SET submitted_at = now() - make_interval(days => $2) WHERE id = $1`, [id, daysAgo]);
    if (!by) continue;
    await applications.claim(ctx[by], id);
    if (note) await applications.addNote(ctx[by], id, { body: note });
    if (summary && config.ai.provider === 'mock') await ai.generate(ctx[by], id);
    if (end !== 'in_review') await applications.changeStatus(ctx[by], id, { status: end, message });
  }
  await backdateSubmissions();
  console.log('Demo data is ready. Every demo account uses the DEMO_PASSWORD in your .env file:');
  for (const p of PEOPLE) console.log(`  ${p.role.padEnd(10)}  ${p.email}`);
}

module.exports = { seed };

if (require.main === module) {
  seed().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
}
