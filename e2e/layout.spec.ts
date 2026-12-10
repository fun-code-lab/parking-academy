import { expect, test } from '@playwright/test';
import { fitCamera, worldToScreen } from '../src/render2d/camera';
import { sceneBounds } from '../src/render2d/renderer2d';
import { getScenario } from '../src/sim/scenario/catalog';

test('HUD and canvas fit at 1280x720 without overlap of the target spot', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?testHooks=1');
  await page.evaluate(() =>
    window.__parkingAcademy?.loadScenario('perp-rev-right', 'guided'),
  );
  const hud = await page.locator('#hud').boundingBox();
  const canvas = await page.locator('canvas').boundingBox();
  expect(hud).not.toBeNull();
  expect(canvas).not.toBeNull();
  if (!hud || !canvas) throw new Error('Missing layout');
  expect(hud.x).toBeGreaterThanOrEqual(0);
  expect(hud.y).toBeGreaterThanOrEqual(0);
  expect(hud.x + hud.width).toBeLessThanOrEqual(1280);
  expect(hud.y + hud.height).toBeLessThanOrEqual(720);
  expect(canvas.x).toBeGreaterThanOrEqual(0);
  expect(canvas.y + canvas.height).toBeLessThanOrEqual(720);
  expect(canvas.x + canvas.width).toBeLessThanOrEqual(1280);
  const scenario = getScenario('perp-rev-right');
  const camera = fitCamera(sceneBounds(scenario), canvas);
  for (const point of scenario.target.polygon) {
    const screen = worldToScreen(point, camera);
    expect(screen.x).toBeGreaterThanOrEqual(0);
    expect(screen.x).toBeLessThanOrEqual(canvas.width);
    expect(screen.y).toBeGreaterThanOrEqual(0);
    expect(screen.y).toBeLessThanOrEqual(canvas.height);
    expect(canvas.y + screen.y).toBeGreaterThanOrEqual(hud.y + hud.height);
  }
});

test('warnings stay above the canvas, clear of the parking lot', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    window.__parkingAcademy?.loadScenario('perp-rev-right', 'practice');
    window.__parkingAcademy?.setVehicleState({
      pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
      gear: 'R',
      v: 0,
      delta: 0,
    });
  });
  const warning = page.locator('[data-feedback="invasionWarning"]');
  await expect(warning).toBeVisible();
  const banner = await warning.boundingBox();
  const canvas = await page.locator('#game').boundingBox();
  expect(banner && canvas && banner.y + banner.height <= canvas.y).toBe(true);
});
