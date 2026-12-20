import { expect, test } from '@playwright/test';
import { DRIVER_FOV } from '../src/render3d/driverCamera';
import { createMirrors } from '../src/render3d/mirrors';
import { fitCamera, worldToScreen } from '../src/render2d/camera';
import { sceneBounds } from '../src/render2d/renderer2d';
import { getScenario } from '../src/sim/scenario/catalog';

// WebGL on machines without a GPU (CI, containers) goes through SwiftShader.
test.use({
  launchOptions: {
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  },
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Page rectangles of the side mirrors, frames included, inside `view`. */
function sideMirrorBoxes(view: Box): Box[] {
  const mirrors = createMirrors();
  mirrors.layout(view.width / view.height);
  const boxes = mirrors.mirrors
    .filter(({ name }) => name !== 'interior')
    .map(({ name }) => {
      const frame = mirrors.group.getObjectByName(`mirror-frame-${name}`) as {
        position: { x: number; y: number; z: number };
        geometry?: { parameters: { width: number; height: number } };
      };
      const { x, y, z } = frame.position;
      const { width, height } = frame.geometry?.parameters ?? {
        width: NaN,
        height: NaN,
      };
      // Pixels per metre at the depth of the frame.
      const scale =
        view.height / 2 / (-z * Math.tan((DRIVER_FOV * Math.PI) / 360));
      return {
        x: view.x + view.width / 2 + (x - width / 2) * scale,
        y: view.y + view.height / 2 - (y + height / 2) * scale,
        width: width * scale,
        height: height * scale,
      };
    });
  mirrors.dispose();
  return boxes;
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

for (const viewport of [
  { width: 560, height: 560 },
  { width: 1100, height: 460 },
  { width: 1920, height: 1080 },
]) {
  test(`side mirrors are on screen and clear of the panels at ${viewport.width.toString()}x${viewport.height.toString()}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?testHooks=1');
    await page.evaluate(() =>
      window.__parkingAcademy?.loadScenario('perp-rev-right', 'practice'),
    );
    await page.keyboard.press('v');
    await page.waitForFunction(() => {
      const mirrors = window.__parkingAcademy?.getState().mirrorsActive;
      return Array.isArray(mirrors) && mirrors.length === 3;
    });
    const view = await page.locator('#game3d').boundingBox();
    const minimap = await page.locator('.minimap').boundingBox();
    const sensors = await page.getByTestId('sensor-panel').boundingBox();
    if (!view || !minimap || !sensors) throw new Error('Missing layout');
    const mirrors = sideMirrorBoxes(view);
    expect(mirrors).toHaveLength(2);
    for (const mirror of mirrors) {
      expect(mirror.x).toBeGreaterThanOrEqual(0);
      expect(mirror.y).toBeGreaterThanOrEqual(0);
      expect(mirror.x + mirror.width).toBeLessThanOrEqual(viewport.width);
      expect(mirror.y + mirror.height).toBeLessThanOrEqual(viewport.height);
      expect(overlap(mirror, minimap)).toBe(false);
      expect(overlap(mirror, sensors)).toBe(false);
    }
  });
}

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
