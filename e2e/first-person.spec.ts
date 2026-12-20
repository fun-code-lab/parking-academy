import { expect, test, type Page } from '@playwright/test';
import { MIRROR_TILT } from '../src/game/mirrorTilt';
import { fitCamera, worldToScreen } from '../src/render2d/camera';
import { palette } from '../src/render2d/palette';
import { sceneBounds } from '../src/render2d/renderer2d';
import { listScenarios } from '../src/sim/scenario/catalog';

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

test('the top-down view shows the kerb colour along the target spot', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  const scenarios = listScenarios().filter((scenario) =>
    scenario.obstacles.some((obstacle) => obstacle.kind === 'kerb'),
  );
  expect(scenarios.length).toBeGreaterThan(0);
  const canvas = page.locator('#game');
  for (const scenario of scenarios) {
    // The exam draws no guidance or sensor overlays over the world.
    await page.evaluate(
      (id) => window.__parkingAcademy?.loadScenario(id, 'exam'),
      scenario.id,
    );
    await expect(canvas).toBeVisible();
    const size = await canvas.evaluate((element) => ({
      width: element.clientWidth,
      height: element.clientHeight,
    }));
    const camera = fitCamera(sceneBounds(scenario), size);
    const points = scenario.obstacles
      .filter((obstacle) => obstacle.kind === 'kerb')
      .flatMap((kerb) => {
        const cos = Math.cos(kerb.theta);
        const sin = Math.sin(kerb.theta);
        // The stretch of the kerb that runs alongside the target spot.
        const along = scenario.target.polygon.map(
          (p) => (p.x - kerb.cx) * cos + (p.y - kerb.cy) * sin,
        );
        const from = Math.max(-kerb.halfL, Math.min(...along));
        const to = Math.min(kerb.halfL, Math.max(...along));
        expect(to, scenario.id).toBeGreaterThan(from);
        return [0.1, 0.3, 0.5, 0.7, 0.9].map((share) => {
          const d = from + (to - from) * share;
          return worldToScreen(
            { x: kerb.cx + d * cos, y: kerb.cy + d * sin },
            camera,
          );
        });
      });
    await expect
      .poll(
        () =>
          canvas.evaluate((element, samples) => {
            const surface = element as HTMLCanvasElement;
            const context = surface.getContext('2d');
            const ratio = surface.width / surface.clientWidth;
            return samples.map(({ x, y }) => {
              const data = context?.getImageData(
                Math.floor(x * ratio),
                Math.floor(y * ratio),
                1,
                1,
              ).data;
              return `#${Array.from(data?.slice(0, 3) ?? [], (channel) =>
                channel.toString(16).padStart(2, '0'),
              ).join('')}`;
            });
          }, points),
        { message: scenario.id },
      )
      .toEqual(points.map(() => palette.kerb));
  }
});

test('mirrorTilt follows the tilt keys, is clamped and survives a reload', async ({
  page,
}) => {
  const errors = await start(page, 'practice');
  await enterFirstPerson(page);
  const expectTilt = (degrees: number) =>
    expect.poll(async () => (await state(page)).mirrorTilt).toBe(degrees);
  await expectTilt(MIRROR_TILT.default);
  for (const degrees of [-13, -16, -19, -20, -20]) {
    await page.keyboard.press('PageDown');
    await expectTilt(degrees);
  }
  for (const degrees of [-17, -14, -11, -8, -5, -2, 0, 0]) {
    await page.keyboard.press('PageUp');
    await expectTilt(degrees);
  }
  await page.keyboard.press('Home');
  await expectTilt(MIRROR_TILT.default);
  await page.keyboard.press('PageDown');
  await expectTilt(-13);

  await page.reload();
  await page.evaluate(() =>
    window.__parkingAcademy?.loadScenario('perp-rev-right', 'practice'),
  );
  await expectTilt(-13);
  await enterFirstPerson(page);
  await expectTilt(-13);
  expect(errors).toEqual([]);
});
