import { expect, test, type Page } from '@playwright/test';
async function state(page: Page) {
  return page.evaluate(() =>
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).getState(),
  );
}
async function ticks(page: Page, n: number) {
  await page.evaluate((count) => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).stepTicks(count);
  }, n);
}
test.beforeEach(async ({ page }) => {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).setManualClock(true);
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).loadScenario('perp-rev-right', 'guided');
  });
});
test('holding up for 60 ticks moves forward in D', async ({ page }) => {
  const start = await state(page);
  await page.keyboard.down('ArrowUp');
  await ticks(page, 60);
  await page.keyboard.up('ArrowUp');
  const end = await state(page);
  expect(end.pose.x).toBeGreaterThan(start.pose.x);
  expect(end.gear).toBe('D');
  expect(end.tick).toBe(60);
  await expect(page.locator('[data-field="speed"]')).toHaveText('2.9 km/h');
});
test('down and left reverse while heading decreases', async ({ page }) => {
  const start = await state(page);
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await ticks(page, 60);
  const end = await state(page);
  expect(end.gear).toBe('R');
  expect(end.pose.theta).toBeLessThan(start.pose.theta);
  expect(end.delta).toBeGreaterThan(0);
});
test('down while moving forward brakes to zero before switching to R', async ({
  page,
}) => {
  await page.keyboard.down('ArrowUp');
  await ticks(page, 60);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  let previous = await state(page);
  let stopped = false;
  for (let i = 0; i < 30; i++) {
    await ticks(page, 1);
    const next = await state(page);
    if (next.speed === 0) {
      stopped = true;
      expect(next.gear).toBe('D');
    }
    if (next.gear === 'R') {
      expect(previous.speed).toBe(0);
      expect(next.speed).toBeLessThan(0);
      expect(stopped).toBe(true);
      return;
    }
    expect(next.speed).toBeLessThanOrEqual(previous.speed);
    previous = next;
  }
  throw new Error('Transmission did not switch to R');
});
test('arrows and Space prevent page scrolling', async ({ page }) => {
  await page.evaluate(() => {
    document.body.style.overflow = 'auto';
    const spacer = document.createElement('div');
    spacer.style.cssText = 'height:3000px;width:3000px;flex-shrink:0';
    document.body.append(spacer);
  });
  const prevented = await page.evaluate(() =>
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].map((code) => {
      const event = new KeyboardEvent('keydown', {
        code,
        bubbles: true,
        cancelable: true,
      });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  );
  expect(prevented).toEqual([true, true, true, true, true]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  expect(
    await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY })),
  ).toEqual({ x: 0, y: 0 });
});
test('Escape pauses the real clock and resumes it', async ({ page }) => {
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).setManualClock(false);
  });
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).paused).toBe(true);
  const paused = await state(page);
  await page.waitForTimeout(150);
  expect((await state(page)).tick).toBe(paused.tick);
  await page.keyboard.press('Escape');
  await expect
    .poll(async () => (await state(page)).tick)
    .toBeGreaterThan(paused.tick);
});
test('R restarts the start pose, gear, steering and timer', async ({
  page,
}) => {
  const start = await state(page);
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await ticks(page, 60);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('r');
  await ticks(page, 0);
  const end = await state(page);
  expect(end.pose).toEqual(start.pose);
  expect(end.gear).toBe(start.gear);
  expect(end.speed).toBe(0);
  expect(end.delta).toBe(0);
  expect(end.tick).toBe(0);
  expect(end.elapsed).toBe(0);
});
for (const size of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`HUD stays outside the rendered world at ${size.width.toString()}x${size.height.toString()}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const hud = await page.locator('#hud').boundingBox();
    const canvas = await page.locator('#game').boundingBox();
    expect(hud).not.toBeNull();
    expect(canvas).not.toBeNull();
    if (!hud || !canvas) throw new Error('Layout boxes missing');
    expect(hud.y + hud.height).toBeLessThanOrEqual(canvas.y);
    expect(canvas.height).toBeGreaterThan(500);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(size.height);
    await page.getByRole('button', { name: 'Pausar', exact: true }).click();
    expect((await state(page)).paused).toBe(true);
    await page.getByRole('button', { name: 'Reiniciar', exact: true }).click();
    expect((await state(page)).paused).toBe(false);
  });
}
