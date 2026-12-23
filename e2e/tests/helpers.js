'use strict';

const { expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

async function signIn(page, name) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(`${name}@example.com`);
  await page.getByLabel('Password').fill('e2e only demo password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

/** Section 508 points to WCAG 2.0 A and AA. The 2.1 and 2.2 rules go beyond that. */
async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target).join(', ')})`)).toEqual([]);
}

module.exports = { signIn, expectAccessible };
