import { expect, test } from '@playwright/test';

test('loads the page with a canvas and no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('canvas#game')).toBeVisible();
  expect(errors).toEqual([]);
});

test('exposes test hooks only with ?testHooks=1', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => window.__parkingAcademy)).toBeUndefined();
  await page.goto('/?testHooks=1');
  expect(
    await page.evaluate(() => window.__parkingAcademy?.getState()),
  ).toMatchObject({
    ready: true,
    scenarioId: 'perp-rev-right',
    view: 'top-down',
  });
});
