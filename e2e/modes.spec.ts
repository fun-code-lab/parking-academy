import { expect, test } from '@playwright/test';
import { getReferenceScript } from '../src/sim/reference/registry';
import { getScenario } from '../src/sim/scenario/catalog';
import type { InputFrame } from '../src/sim/types';

const keys: Readonly<Record<keyof InputFrame, string>> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  brake: 'Space',
  center: 'c',
};

for (const mode of ['guided', 'practice'] as const) {
  test(`${mode} reference completes CORRECT with mode-appropriate hints`, async ({
    page,
  }) => {
    await page.goto('/?testHooks=1');
    const initial = await page.evaluate((selectedMode) => {
      const hooks = window.__parkingAcademy;
      if (!hooks) throw new Error('Hooks missing');
      hooks.setManualClock(true);
      hooks.loadScenario('perp-rev-right', selectedMode);
      return hooks.getState();
    }, mode);
    expect(initial.mode).toBe(mode);
    expect(initial.outcome).toBeNull();
    if (mode === 'guided')
      expect(initial.hintKey).toBe('hint.perpRev.approach');
    else expect(initial.hintKey).toBeNull();
    const hints = new Set<string>();
    if (initial.hintKey) hints.add(initial.hintKey);
    const scenario = getScenario('perp-rev-right');
    for (const segment of getReferenceScript(scenario.referenceScriptId)
      .segments) {
      if (mode === 'practice' && segment.input.center) {
        // The script's centring aid is replaced by actual opposite-arrow presses.
        // Release at zero so holding the opposite arrow cannot counter-steer.
        for (let tick = 0; tick < segment.ticks; tick++) {
          const delta = await page.evaluate(
            () => window.__parkingAcademy?.getState().delta ?? 0,
          );
          const steering =
            delta > 1e-12 ? 'ArrowRight' : delta < -1e-12 ? 'ArrowLeft' : null;
          const held = (Object.keys(keys) as (keyof InputFrame)[])
            .filter((key) => key !== 'center' && segment.input[key])
            .map((key) => keys[key]);
          if (steering) held.push(steering);
          for (const key of held) await page.keyboard.down(key);
          await page.evaluate(() => window.__parkingAcademy?.stepTicks(1));
          for (const key of held) await page.keyboard.up(key);
        }
        continue;
      }
      const held = (Object.keys(keys) as (keyof InputFrame)[])
        .filter((key) => segment.input[key])
        .map((key) => keys[key]);
      for (const key of held) await page.keyboard.down(key);
      const state = await page.evaluate((ticks) => {
        const hooks = window.__parkingAcademy;
        if (!hooks) throw new Error('Hooks missing');
        hooks.stepTicks(ticks);
        return hooks.getState();
      }, segment.ticks);
      if (state.hintKey) hints.add(state.hintKey);
      if (mode === 'practice') expect(state.hintKey).toBeNull();
      for (const key of held) await page.keyboard.up(key);
    }
    const final = await page.evaluate(() =>
      window.__parkingAcademy?.getState(),
    );
    expect(final?.parked).toBe(true);
    expect(final?.outcome).toBe('CORRECT');
    expect(final?.hintKey).toBeNull();
    if (mode === 'guided') expect(hints.size).toBeGreaterThan(1);
    await page.evaluate(() => window.__parkingAcademy?.stepTicks(60));
    expect(
      await page.evaluate(() => window.__parkingAcademy?.getState()),
    ).toEqual(final);
  });
}

test('exam ignores C and ends NOT_COMPLETED at 18000 ticks', async ({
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
  const turned = await page.evaluate(() => {
    window.__parkingAcademy?.stepTicks(20);
    return window.__parkingAcademy?.getState();
  });
  expect(turned?.delta).toBeGreaterThan(0);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('c');
  const before = await page.evaluate(() => {
    window.__parkingAcademy?.stepTicks(17979);
    return window.__parkingAcademy?.getState();
  });
  expect(before).toMatchObject({
    mode: 'exam',
    tick: 17999,
    hintKey: null,
    outcome: null,
  });
  expect(before?.delta).toBe(turned?.delta);
  await page.keyboard.up('c');
  const final = await page.evaluate(() => {
    window.__parkingAcademy?.stepTicks(1);
    return window.__parkingAcademy?.getState();
  });
  expect(final).toMatchObject({
    tick: 18000,
    elapsed: 300,
    parked: false,
    outcome: 'NOT_COMPLETED',
  });
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(60));
  expect(
    await page.evaluate(() => window.__parkingAcademy?.getState()),
  ).toEqual(final);
});

test('exam hides invasion feedback but retains collision warnings and response', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  await page.evaluate(() => {
    const hooks = window.__parkingAcademy;
    if (!hooks) throw new Error('Hooks missing');
    hooks.setManualClock(true);
    hooks.loadScenario('perp-rev-right', 'exam');
    hooks.setVehicleState({
      pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
      gear: 'R',
      v: 0,
      delta: 0,
    });
  });
  await expect(page.locator('[data-feedback="invasionWarning"]')).toBeHidden();
  await page.evaluate(() =>
    window.__parkingAcademy?.setVehicleState({
      pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
      gear: 'D',
      v: 0,
      delta: 0,
    }),
  );
  await page.keyboard.down('ArrowUp');
  const hit = await page.evaluate(() => {
    const hooks = window.__parkingAcademy;
    if (!hooks) throw new Error('Hooks missing');
    for (let i = 0; i < 300 && hooks.getState().collisions === 0; i++)
      hooks.stepTicks(1);
    return hooks.getState();
  });
  expect(hit.collisions).toBe(1);
  expect(hit.speed).toBe(0);
  await expect(
    page.locator('[data-feedback="collisionWarning"]'),
  ).toBeVisible();
});
