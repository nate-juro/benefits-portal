'use strict';

const { test, expect } = require('@playwright/test');
const { signIn, expectAccessible } = require('./helpers');

for (const [name, path] of [['home', '/'], ['sign in', '/sign-in'], ['register', '/register'], ['not found', '/nowhere']]) {
  test(`${name} page has no axe violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });
}

test('applicant pages', async ({ page }) => {
  await signIn(page, 'june.applicant');
  await expect(page.getByRole('table')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Cash assistance' }).click();
  await expect(page.getByRole('region', { name: 'Message from your caseworker' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Withdraw application' }).click();
  await expect(page.getByRole('dialog', { name: 'Withdraw this application?' })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Withdraw application' })).toBeFocused();
  await page.goto('/apply');
  await expect(page.getByRole('group', { name: 'Which program do you need?' })).toBeVisible();
  await expectAccessible(page);
});

test('caseworker pages', async ({ page }) => {
  await signIn(page, 'dana.caseworker');
  await expect(page.getByRole('table')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('row', { name: /Alex Rivera/ }).getByRole('link').click();
  await expect(page.getByText('AI draft, not reviewed')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Reject…' }).click();
  await page.getByLabel('What was wrong with it?').fill('It left out the change in work hours.');
  await page.getByRole('button', { name: 'Reject summary' }).click();
  await expect(page.getByRole('heading', { name: 'Case summary' })).toBeFocused();
  await page.getByRole('button', { name: 'Draft a summary' }).click(); // leaves a draft for later tests
  await expect(page.getByText('AI draft, not reviewed')).toBeVisible();
  await page.getByRole('link', { name: 'Audit log' }).click();
  await page.getByRole('button', { name: 'Check for tampering' }).click();
  await expect(page.getByText('No tampering found.')).toBeVisible();
  await expectAccessible(page);
});

test('keyboard: the skip link is first and moves past the header', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused();
  await page.locator('body').evaluate(() => document.activeElement.blur());
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await skip.focus();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email address')).toBeFocused();
});

test('reflow: no page scrolls sideways at 320 pixels wide', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await signIn(page, 'dana.caseworker');
  for (const path of ['/', '/cases', '/audit']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
  await page.goto('/cases');
  await page.getByRole('row', { name: /Alex Rivera/ }).getByRole('link').click();
  await expect(page.getByText('AI draft, not reviewed')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
