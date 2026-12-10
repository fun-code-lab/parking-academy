import { expect, test } from '@playwright/test';
import { getReferenceScript } from '../src/sim/reference/registry';
import { runScript } from '../src/sim/reference/runner';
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

for (const id of ['perp-rev-right', 'par-rev-left']) {
  test(`${id} parks with zero collisions using the reference keyboard inputs`, async ({
    page,
  }) => {
    const scenario = getScenario(id);
    const script = getReferenceScript(scenario.referenceScriptId);
    const reference = runScript(scenario, script);
    const expected = reference.trajectory.at(-1)?.state;
    if (!expected) throw new Error('Missing final reference state');
    await page.goto('/?testHooks=1');
    await page.evaluate((scenarioId) => {
      const hooks = window.__parkingAcademy;
      if (!hooks) throw new Error('Hooks missing');
      hooks.setManualClock(true);
      hooks.loadScenario(scenarioId, 'guided');
    }, id);

    for (const segment of script.segments) {
      const held = (Object.keys(keys) as (keyof InputFrame)[])
        .filter((control) => segment.input[control])
        .map((control) => keys[control]);
      for (const key of held) await page.keyboard.down(key);
      await page.evaluate((ticks) => {
        const hooks = window.__parkingAcademy;
        if (!hooks) throw new Error('Hooks missing');
        hooks.stepTicks(ticks);
      }, segment.ticks);
      for (const key of held) await page.keyboard.up(key);
    }

    const final = await page.evaluate(() => {
      if (!window.__parkingAcademy) throw new Error('Hooks missing');
      return window.__parkingAcademy.getState();
    });
    expect(final.scenarioId).toBe(id);
    expect(final.parked).toBe(true);
    expect(final.collisions).toBe(0);
    expect(final.speed).toBe(0);
    expect(final.delta).toBe(0);
    expect(final.gear).toBe(expected.gear);
    // Session completion may freeze the last stationary hold early, but must
    // include the forward correction and reach the runner's final pose.
    expect(final.pose).toEqual(expected.pose);
  });
}
