import { expect, test, type Page } from '@playwright/test';

type Hooks = NonNullable<Window['__parkingAcademy']>;

async function start(page: Page, mode: 'guided' | 'practice' | 'exam') {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?testHooks=1&fps=1');
  await page.evaluate((selectedMode) => {
    const hooks = window.__parkingAcademy;
    if (!hooks) throw new Error('Hooks missing');
    hooks.loadScenario('perp-rev-right', selectedMode);
  }, mode);
  return errors;
}

const state = (page: Page) =>
  page.evaluate(() => (window.__parkingAcademy as Hooks).getState());

async function enterFirstPerson(page: Page) {
  await page.keyboard.press('v');
  await expect(page.locator('#game3d')).toBeVisible();
  await page.waitForFunction(() => {
    const mirrors = window.__parkingAcademy?.getState().mirrorsActive;
    return Array.isArray(mirrors) && mirrors.length === 3;
  });
}

test('V switches to first person with three live mirrors and back', async ({
  page,
}) => {
  const errors = await start(page, 'practice');
  expect((await state(page)).view).toBe('top-down');
  await enterFirstPerson(page);
  expect((await state(page)).view).toBe('first-person');
  await expect(page.locator('#game')).toBeHidden();
  const first = await page.evaluate(() => {
    const mirrors = window.__parkingAcademy?.getState().mirrorsActive;
    return mirrors ? mirrors.map((m) => m.lastRenderTick) : [];
  });
  await page.waitForFunction((before) => {
    const mirrors = window.__parkingAcademy?.getState().mirrorsActive;
    return (
      mirrors !== undefined &&
      mirrors !== false &&
      mirrors.every((m, i) => m.lastRenderTick > (before[i] ?? 0))
    );
  }, first);
  await page.keyboard.press('v');
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#game3d')).toHaveCount(0);
  expect((await state(page)).mirrorsActive).toBe(false);
  expect(errors).toEqual([]);
});

test('minimap shows in practice and guided modes and is hidden in the exam', async ({
  page,
}) => {
  await start(page, 'practice');
  await enterFirstPerson(page);
  await expect(page.locator('.minimap')).toBeVisible();
  for (const mode of ['guided', 'exam'] as const) {
    await page.evaluate(
      (selectedMode) =>
        window.__parkingAcademy?.loadScenario('perp-rev-right', selectedMode),
      mode,
    );
    await expect(page.locator('#game3d')).toBeVisible();
    await expect(page.locator('.minimap')).toHaveCount(mode === 'exam' ? 0 : 1);
  }
});

test('the rear camera shows in R even when stopped and hides in D', async ({
  page,
}) => {
  const errors = await start(page, 'practice');
  await enterFirstPerson(page);
  expect((await state(page)).rearCameraVisible).toBe(false);
  const set = (gear: 'D' | 'R') =>
    page.evaluate((selectedGear) => {
      const hooks = window.__parkingAcademy as Hooks;
      const { pose } = hooks.getState();
      hooks.setVehicleState({ pose, gear: selectedGear, v: 0, delta: 0.3 });
    }, gear);
  await set('R');
  await page.waitForFunction(
    () => window.__parkingAcademy?.getState().rearCameraVisible === true,
  );
  await set('D');
  await page.waitForFunction(
    () => window.__parkingAcademy?.getState().rearCameraVisible === false,
  );
  expect(errors).toEqual([]);
});

test('ten view toggles leave a working game without errors', async ({
  page,
}) => {
  const errors = await start(page, 'practice');
  for (let i = 0; i < 10; i++) {
    await enterFirstPerson(page);
    await page.keyboard.press('v');
    await expect(page.locator('#game3d')).toHaveCount(0);
  }
  await enterFirstPerson(page);
  expect((await state(page)).view).toBe('first-person');
  expect(errors).toEqual([]);
});

test('?fps=1 shows a frame-rate meter', async ({ page }) => {
  await start(page, 'practice');
  await enterFirstPerson(page);
  await expect(page.getByTestId('fps-meter')).toHaveText(/^\d+ FPS$/);
});

test('the parking sensor panel shows in the driver view, except in the exam', async ({
  page,
}) => {
  const errors = await start(page, 'practice');
  const panel = page.getByTestId('sensor-panel');
  await expect(panel).toHaveCount(0);
  await enterFirstPerson(page);
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('aria-label', 'Sensores de aparcamiento');
  await page.keyboard.press('v');
  await expect(panel).toHaveCount(0);
  await start(page, 'exam');
  await enterFirstPerson(page);
  await expect(page.locator('#game3d')).toBeVisible();
  await expect(panel).toHaveCount(0);
  expect(errors).toEqual([]);
});
