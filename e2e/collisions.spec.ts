import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    const hooks =
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })();
    hooks.setManualClock(true);
    hooks.setVehicleState({
      pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
      gear: 'D',
      v: 0,
      delta: 0,
    });
  });
});
test('driving into a parked car stops, counts once and warns; backing away is possible', async ({
  page,
}) => {
  await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 300; i++) {
    const hit = await page.evaluate(() => {
      const hooks =
        window.__parkingAcademy ??
        (() => {
          throw new Error('Hooks missing');
        })();
      hooks.stepTicks(1);
      return hooks.getState().collisions > 0;
    });
    if (hit) break;
  }
  const hit = await page.evaluate(() =>
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).getState(),
  );
  expect(hit.pose.y).toBeLessThan(4);
  expect(hit.collisions).toBe(1);
  expect(hit.speed).toBe(0);
  await expect(page.locator('[data-field="collisions"]')).toHaveText('1');
  await expect(
    page.locator('[data-feedback="collisionWarning"]'),
  ).toBeVisible();
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).stepTicks(89);
  });
  expect(
    (
      await page.evaluate(() =>
        (
          window.__parkingAcademy ??
          (() => {
            throw new Error('Hooks missing');
          })()
        ).getState(),
      )
    ).collisions,
  ).toBe(1);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).stepTicks(60);
  });
  const away = await page.evaluate(() =>
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).getState(),
  );
  expect(away.pose.y).toBeGreaterThan(hit.pose.y);
  expect(away.speed).toBeLessThan(0);
  expect(away.collisions).toBe(1);
  await expect(page.locator('[data-feedback="collisionWarning"]')).toBeHidden();
});
test('placing the car parked and waiting one second ends the attempt', async ({
  page,
}) => {
  await page.evaluate(() => {
    const hooks =
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })();
    hooks.setVehicleState({
      pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
      gear: 'R',
      v: 0,
      delta: 0,
    });
    hooks.stepTicks(59);
  });
  expect(
    (
      await page.evaluate(() =>
        (
          window.__parkingAcademy ??
          (() => {
            throw new Error('Hooks missing');
          })()
        ).getState(),
      )
    ).parked,
  ).toBe(false);
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).stepTicks(1);
  });
  expect(
    (
      await page.evaluate(() =>
        (
          window.__parkingAcademy ??
          (() => {
            throw new Error('Hooks missing');
          })()
        ).getState(),
      )
    ).parked,
  ).toBe(true);
  await expect(page.locator('[data-feedback="parked"]')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => {
    (
      window.__parkingAcademy ??
      (() => {
        throw new Error('Hooks missing');
      })()
    ).stepTicks(60);
  });
  expect(
    (
      await page.evaluate(() =>
        (
          window.__parkingAcademy ??
          (() => {
            throw new Error('Hooks missing');
          })()
        ).getState(),
      )
    ).tick,
  ).toBe(60);
});
