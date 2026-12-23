'use strict';

const { test, expect } = require('@playwright/test');
const { signIn, expectAccessible } = require('./helpers');

test('an applicant applies, a caseworker reviews with AI help and decides, the applicant sees why', async ({ browser }) => {
  const applicant = await (await browser.newContext()).newPage();
  await applicant.goto('/register');
  await applicant.getByLabel('Full name').fill('Robin Vale');
  await applicant.getByLabel('Email address').fill('robin@example.com');
  await applicant.getByLabel('Password').fill('river otter lamp post');
  await applicant.getByRole('button', { name: 'Create account' }).click();
  await applicant.getByRole('main').getByRole('link', { name: 'Apply for benefits' }).click();
  await applicant.getByText('Food assistance').click();
  await applicant.getByRole('button', { name: 'Continue' }).click();

  // Step 1: a realistic SSN is refused, and the problem is explained.
  await applicant.getByLabel('First name').fill('Robin');
  await applicant.getByLabel('Last name').fill('Vale');
  await applicant.getByLabel('Date of birth').fill('1988-03-09');
  await applicant.getByLabel('Social Security number').fill('123-45-6789');
  await applicant.getByLabel('Phone').fill('217-555-0177');
  await applicant.getByLabel('Street address').fill('77 Fern Court');
  await applicant.getByLabel('City').fill('Cedar Valley');
  await applicant.getByLabel('ZIP code').fill('00001');
  await applicant.getByRole('button', { name: 'Save and continue' }).click();
  await expect(applicant.getByRole('alert')).toContainText('starting with 000 or 666');
  await expectAccessible(applicant);
  await applicant.getByRole('alert').getByRole('link').click();
  await expect(applicant.getByLabel('Social Security number')).toBeFocused();
  await applicant.keyboard.type('000-55-1234');
  await applicant.getByLabel('Social Security number').fill('000-55-1234');
  await applicant.getByRole('button', { name: 'Save and continue' }).click();

  await expect(applicant.getByRole('heading', { name: 'Your household' })).toBeFocused();
  await applicant.getByRole('button', { name: 'Add a person' }).click();
  await applicant.getByLabel('Full name').fill('Wren Vale');
  await applicant.getByLabel('Relationship to you').selectOption('Child');
  await applicant.getByLabel('Year of birth').fill('2017');
  await expectAccessible(applicant);
  await applicant.getByRole('button', { name: 'Save and continue' }).click();

  await applicant.getByLabel('Employment status').selectOption('Employed');
  await applicant.getByLabel('Monthly household income').fill('$1,450.50');
  await applicant.getByLabel('Monthly household expenses').fill('1600');
  await expectAccessible(applicant);
  await applicant.getByRole('button', { name: 'Save and continue' }).click();

  await applicant.getByLabel('Why do you need help right now?').fill('Robin Vale here. My shifts were cut in half.');
  await applicant.getByRole('button', { name: 'Save and continue' }).click();
  await expect(applicant.getByText('$1,450.50')).toBeVisible();
  await expect(applicant.getByText('***-**-1234')).toBeVisible();
  await expectAccessible(applicant);
  await applicant.getByRole('button', { name: 'Submit application' }).click();
  await expect(applicant.getByText('Your application was submitted.')).toBeVisible();
  await expectAccessible(applicant);

  const worker = await (await browser.newContext()).newPage();
  await signIn(worker, 'marcus.caseworker');
  await worker.getByLabel('Name or case number').fill('Robin');
  await worker.getByRole('button', { name: 'Search' }).click();
  await expect(worker.getByText('1 case, oldest first')).toBeVisible();
  await worker.getByRole('row', { name: /Robin Vale/ }).getByRole('link').click();
  await worker.getByRole('button', { name: 'Assign to me' }).click();

  await worker.getByRole('button', { name: 'Draft a summary' }).click();
  await expect(worker.getByText('AI draft, not reviewed')).toBeVisible();
  await expect(worker.getByLabel('Overview')).toHaveValue(/shifts were cut/);
  await expect(worker.getByLabel('Overview')).not.toHaveValue(/Robin/);
  await expectAccessible(worker);
  await worker.getByLabel('Overview').fill('Shifts were cut in half. Checked by Marcus.');
  await worker.getByText('I checked this summary against the application.').click();
  await worker.getByRole('button', { name: 'Approve summary' }).click();
  await expect(worker.getByText(/Edited and approved by Marcus Oyelaran/)).toBeVisible();

  await worker.getByRole('button', { name: 'Show full SSN' }).click();
  await worker.getByLabel('Why do you need the full SSN?').fill('Matching a paper form');
  await worker.getByRole('button', { name: 'Show SSN' }).click();
  await expect(worker.getByText('000-55-1234')).toBeVisible();
  await expect(worker.getByText('Reason: Matching a paper form')).toBeVisible();

  await worker.getByLabel('What should happen now?').selectOption('Approve');
  await worker.getByLabel('Message to the applicant').fill('You qualify for food assistance.');
  await worker.getByRole('button', { name: 'Send and update case' }).click();
  await expect(worker.getByText('The case was updated')).toBeVisible();
  await expectAccessible(worker);

  await applicant.reload();
  await expect(applicant.getByText('Your application was approved.')).toBeVisible();
  await expect(applicant.getByRole('region', { name: 'Message from your caseworker' })).toContainText('You qualify');
  await expect(applicant.getByText('Shifts were cut in half. Checked by Marcus.')).toHaveCount(0);
});
