import { expect, test, type Page } from '@playwright/test';

type Hooks = NonNullable<Window['__parkingAcademy']>;

async function load(page: Page, mode: 'practice' | 'exam') {
  await page.goto('/?testHooks=1');
  await page.evaluate((selected) => {
    const hooks = window.__parkingAcademy as Hooks;
    hooks.loadScenario('perp-rev-right', selected);
    hooks.setManualClock(true);
  }, mode);
}

const rearLevels = (page: Page) =>
  page.evaluate(() =>
    (window.__parkingAcademy as Hooks)
      .getParkingSensors()
      ?.filter((reading) => reading.end === 'rear')
      .map((reading) => reading.level),
  );

test('rear sensors light up as the car reverses towards the kerb', async ({
  page,
}) => {
  await load(page, 'practice');
  const place = (y: number) =>
    page.evaluate((rearAxleY) => {
      const hooks = window.__parkingAcademy as Hooks;
      hooks.setVehicleState({
        pose: { x: 0, y: rearAxleY, theta: Math.PI / 2 },
        gear: 'R',
        v: 0,
        delta: 0,
      });
      hooks.stepTicks(1);
    }, y);
  // Reversing into the bay: the back kerb is 0.4 m behind the bumper at -3.85.
  await place(-2.2);
  expect(await rearLevels(page)).toEqual([0, 0, 0, 0]);
  await place(-3.0);
  expect(await rearLevels(page)).toEqual([1, 1, 1, 1]);
  await place(-3.95);
  expect(await rearLevels(page)).toEqual([3, 3, 3, 3]);
});

test('the exam and the Settings switch turn the sensors off', async ({
  page,
}) => {
  await load(page, 'exam');
  expect(await rearLevels(page)).toBeUndefined();
  await page.evaluate(() => {
    localStorage.setItem(
      'parkingAcademy.preferences.v1',
      JSON.stringify({ sensors: false, sensorSound: false }),
    );
  });
  await load(page, 'practice');
  await page.evaluate(() => {
    (window.__parkingAcademy as Hooks).stepTicks(1);
  });
  expect(await rearLevels(page)).toBeUndefined();
});

test('Settings shows both sensor switches', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ajustes' }).click();
  const sensors = page.getByRole('checkbox', {
    name: 'Sensores de aparcamiento (modos guiado y práctica)',
  });
  await expect(sensors).toBeChecked();
  await sensors.uncheck();
  await expect(
    page.getByRole('checkbox', { name: 'Sonido de los sensores' }),
  ).toBeChecked();
  const saved = await page.evaluate(() =>
    localStorage.getItem('parkingAcademy.preferences.v1'),
  );
  expect(JSON.parse(saved ?? '{}')).toEqual({
    sensors: false,
    sensorSound: true,
    minimap: true,
    collisionSound: true,
  });
});
