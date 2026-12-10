import { expect, test } from '@playwright/test';
import { getReferenceScript } from '../src/sim/reference/registry';
import { getScenario } from '../src/sim/scenario/catalog';
import type { InputFrame } from '../src/sim/types';

test('results replay supports pause, speed, scrubbing and return without changing the attempt', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    const hooks = window.__parkingAcademy;
    if (!hooks) throw new Error('Hooks missing');
    hooks.setManualClock(true);
    hooks.loadScenario('perp-rev-right', 'exam');
  });
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(20));
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(17980));
  const screens = page.locator('#screens');
  await expect(screens).toHaveAttribute('data-screen', 'results');
  const final = await page.evaluate(() => window.__parkingAcademy?.getState());
  await page
    .getByRole('button', { name: 'Ver repetición', exact: true })
    .click();
  await expect(screens).toHaveAttribute('data-screen', 'replay');
  const position = page.locator('[data-replay-position]');
  await expect
    .poll(async () => Number(await position.getAttribute('data-tick')))
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Pausar', exact: true }).click();
  const tick = await position.getAttribute('data-tick');
  await page.waitForTimeout(100);
  await expect(position).toHaveAttribute('data-tick', tick ?? '');
  await page
    .getByRole('combobox', { name: 'Velocidad', exact: true })
    .selectOption('0.5');
  const seek = page.getByRole('slider');
  await seek.focus();
  await seek.press('End');
  await expect(position).toHaveAttribute('data-tick', '18000');
  await seek.press('Home');
  await expect(position).toHaveAttribute('data-tick', '0');
  const colors = await page
    .locator('[data-replay-legend] span')
    .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
  expect(colors[0]).not.toBe(colors[1]);
  await expect(page.locator('canvas')).toBeVisible();
  expect(
    await page.evaluate(() => window.__parkingAcademy?.getState()),
  ).toEqual(final);
  await page.keyboard.press('Escape');
  await expect(screens).toHaveAttribute('data-screen', 'results');
  await page
    .getByRole('button', { name: 'Ver repetición', exact: true })
    .click();
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await expect(screens).toHaveAttribute('data-screen', 'results');
});

test('demo plays from the scenario menu with captions, axle legend and playback controls', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await page.getByRole('button', { name: /^Ver:/ }).first().click();
  const screens = page.locator('#screens');
  await expect(screens).toHaveAttribute('data-screen', 'demo');
  const caption = page.locator('[data-demo-caption]');
  await expect
    .poll(async () => Number(await caption.getAttribute('data-tick')))
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Pausar', exact: true }).click();
  const tick = await caption.getAttribute('data-tick');
  await page.waitForTimeout(100);
  await expect(caption).toHaveAttribute('data-tick', tick ?? '');
  await expect(page.locator('[data-demo-legend]')).toContainText(
    'Eje delantero',
  );
  await expect(page.locator('[data-demo-legend]')).toContainText('Eje trasero');
  const colors = await page
    .locator('[data-demo-legend] span')
    .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
  expect(colors[0]).not.toBe(colors[1]);
  await page
    .getByRole('combobox', { name: 'Velocidad', exact: true })
    .selectOption('2');
  const seek = page.getByLabel('Posici\u00f3n');
  const lastTick = await seek.getAttribute('max');
  await seek.focus();
  await seek.fill(String(Number(lastTick) - 1));
  await page.getByRole('button', { name: 'Reproducir', exact: true }).click();
  await expect(caption).toHaveAttribute('data-tick', lastTick ?? '');
  await expect(caption).not.toBeEmpty();
  await page.getByRole('button', { name: 'Reiniciar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Pausar', exact: true }),
  ).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  expect(
    await page.evaluate(() => window.__parkingAcademy?.getState().tick),
  ).toBe(0);
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await expect(screens).toHaveAttribute('data-screen', 'scenarios');
});

test('guided journey saves a clean result and retains it after changing language and reload', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => window.__parkingAcademy?.setManualClock(true));
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await page
    .getByRole('button', {
      name: 'Bater\u00eda marcha atr\u00e1s a la derecha',
      exact: true,
    })
    .click();
  await page.getByRole('button', { name: 'Guiado', exact: true }).click();
  const keys: Record<keyof InputFrame, string> = {
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    brake: 'Space',
    center: 'c',
  };
  const scenario = getScenario('perp-rev-right');
  for (const segment of getReferenceScript(scenario.referenceScriptId)
    .segments) {
    const held = (Object.keys(keys) as (keyof InputFrame)[])
      .filter((key) => segment.input[key])
      .map((key) => keys[key]);
    for (const key of held) await page.keyboard.down(key);
    await page.evaluate(
      (ticks) => window.__parkingAcademy?.stepTicks(ticks),
      segment.ticks,
    );
    for (const key of held) await page.keyboard.up(key);
  }
  await expect(page.locator('#screens')).toHaveAttribute(
    'data-screen',
    'results',
  );
  await expect(
    page.getByRole('heading', { name: 'Correcto', exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-diagnosis]')).toHaveText('Maniobra limpia.');
  await page
    .getByRole('button', { name: 'Ver repetición', exact: true })
    .click();
  const slider = page.getByRole('slider');
  const max = Number(await slider.getAttribute('max'));
  await slider.fill(String(max - 1));
  await expect
    .poll(async () =>
      Number(
        await page.locator('[data-replay-position]').getAttribute('data-tick'),
      ),
    )
    .toBe(max);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#screens')).toContainText('Guiado: Correcto');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('combobox').selectOption('en');
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#screens')).toContainText('Guided: Correct');
});

test('screens can be navigated with the keyboard', async ({ page }) => {
  await page.goto('/?testHooks=1');
  const screens = page.locator('#screens');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'scenarios');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'mode');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'driving');
  await page.keyboard.press('Escape');
  await expect(screens).toHaveAttribute('data-screen', 'pause');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'settings');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(screens).toHaveAttribute('data-screen', 'driving');
  await page.evaluate(() => {
    window.__parkingAcademy?.setManualClock(true);
    window.__parkingAcademy?.stepTicks(18000);
  });
  await expect(screens).toHaveAttribute('data-screen', 'results');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'replay');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(screens).toHaveAttribute('data-screen', 'demo');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(screens).toHaveAttribute('data-screen', 'menu');
});
