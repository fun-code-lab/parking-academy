import { expect, test } from '@playwright/test';

test('no external requests', async ({ page }) => {
  const external: string[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (
      url.hostname !== 'localhost' &&
      url.hostname !== '127.0.0.1' &&
      url.hostname !== '::1'
    ) {
      external.push(url.href);
      await route.abort();
    } else await route.continue();
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  expect(external).toEqual([]);
});
