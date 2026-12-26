import { expect, test, type Page } from '@playwright/test';

// A phone held sideways: a coarse pointer. SwiftShader gives WebGL without a GPU.
test.use({
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  launchOptions: {
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  },
});

async function drive(page: Page) {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    window.__parkingAcademy?.loadScenario('perp-rev-right', 'practice');
  });
}

const state = (page: Page) =>
  page.evaluate(() => window.__parkingAcademy?.getState());

/** Holds a finger (the mouse, as a pointer) on a key of the pad. */
async function hold(page: Page, code: string) {
  const box = await page
    .locator(`.touch-key[data-code="${code}"]`)
    .boundingBox();
  if (!box) throw new Error(`no key ${code}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
}

test('the pad drives the car and leaves the lot visible', async ({ page }) => {
  await drive(page);
  const pad = page.locator('.touch-pad');
  await expect(pad).toBeVisible();
  const before = (await state(page))?.pose;
  await hold(page, 'ArrowUp');
  await page.waitForFunction(
    () => (window.__parkingAcademy?.getState().speed ?? 0) > 0.5,
  );
  await page.mouse.up();
  expect((await state(page))?.pose).not.toEqual(before);

  const padBox = await pad.boundingBox();
  const lot = await page.locator('#game').boundingBox();
  if (!padBox || !lot) throw new Error('missing boxes');
  expect(lot.x).toBeGreaterThanOrEqual(padBox.x + padBox.width);
  // The header must not take the screen of a phone held sideways.
  expect(lot.height).toBeGreaterThan(390 * 0.6);
});

test('the minimap sits beside the pad and can be turned off', async ({
  page,
}) => {
  await drive(page);
  await page.keyboard.press('v');
  const minimap = page.locator('.minimap');
  await expect(minimap).toBeVisible();
  const padBox = await page.locator('.touch-pad').boundingBox();
  const mapBox = await minimap.boundingBox();
  if (!padBox || !mapBox) throw new Error('missing boxes');
  expect(mapBox.x).toBeGreaterThanOrEqual(padBox.x + padBox.width);

  await page.keyboard.press('Escape');
  await expect(page.locator('.touch-pad')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ajustes' }).tap();
  await page.locator('[data-preference="minimap"]').uncheck();
  await page.getByRole('button', { name: 'Volver' }).tap();
  await page.getByRole('button', { name: 'Continuar' }).tap();
  await expect(page.locator('#game3d')).toBeVisible();
  await expect(page.locator('.touch-pad')).toBeVisible();
  await expect(minimap).toHaveCount(0);
});
