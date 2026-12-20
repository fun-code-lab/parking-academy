import { expect, test, type Page } from '@playwright/test';
import { fitCamera, worldToScreen } from '../src/render2d/camera';
import { sceneBounds } from '../src/render2d/renderer2d';
import { getReferenceScript } from '../src/sim/reference/registry';
import { runScript } from '../src/sim/reference/runner';
import en from '../src/i18n/en.json' with { type: 'json' };
import es from '../src/i18n/es.json' with { type: 'json' };
import { getScenario } from '../src/sim/scenario/catalog';
import type { InputFrame } from '../src/sim/types';

// The challenge minimap lives in the first-person view; WebGL on machines
// without a GPU goes through SwiftShader.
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

/** Chooses the scenario and mode through the menus, as a player would. */
async function playFromMenu(page: Page, scenarioId: string, mode: string) {
  await page.getByRole('button', { name: es['menu.start'] }).click();
  await page
    .getByRole('button', {
      name: es[`scenarios.${scenarioId}` as keyof typeof es],
      exact: true,
    })
    .click();
  await page.getByRole('button', { name: mode, exact: true }).click();
}

const getState = (page: Page) =>
  page.evaluate(() => {
    if (!window.__parkingAcademy) throw new Error('Hooks missing');
    return window.__parkingAcademy.getState();
  });

test('the mode selector shows Guided, Practice, Exam, Challenge in order', async ({
  page,
}) => {
  await page.goto('/?testHooks=1');
  await page.getByRole('button', { name: es['menu.start'] }).click();
  await page
    .getByRole('button', {
      name: es['scenarios.perp-rev-right'],
      exact: true,
    })
    .click();
  await expect(page.locator('#screens button')).toHaveText([
    es.guided,
    es.practice,
    es.exam,
    es.challenge,
    es['menu.back'],
  ]);
  expect([en.guided, en.practice, en.exam, en.challenge]).toEqual([
    'Guided',
    'Practice',
    'Exam',
    'Challenge',
  ]);
});

const area = (bounds: {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}) => (bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY);

for (const id of ['perp-rev-right', 'par-rev-left', 'ang-fwd-right']) {
  test(`Challenge loads ${id} with narrow geometry and the same target`, async ({
    page,
  }) => {
    await page.goto('/?testHooks=1');
    await playFromMenu(page, id, es.practice);
    const practice = await getState(page);
    await page.goto('/?testHooks=1');
    await playFromMenu(page, id, es.challenge);
    const challenge = await getState(page);
    expect(practice.mode).toBe('practice');
    expect(challenge.mode).toBe('challenge');
    expect(challenge.scenarioId).toBe(id);
    expect(area(challenge.bounds)).toBeLessThanOrEqual(
      0.8 * area(practice.bounds),
    );
    expect(challenge.bounds).toEqual(
      getScenario(id, { challenge: true }).bounds,
    );
    expect(challenge.target).toEqual(practice.target);
  });
}

test('Challenge plays by the Practice rules', async ({ page }) => {
  // Counts strokes in the colour reserved for the reference path and ghost car.
  await page.addInitScript(() => {
    const counter = window as unknown as { guideStrokes: number };
    counter.guideStrokes = 0;
    const prototype = CanvasRenderingContext2D.prototype;
    for (const name of ['stroke', 'strokeRect'] as const) {
      const original = Reflect.get(prototype, name) as (
        this: CanvasRenderingContext2D,
        ...args: unknown[]
      ) => void;
      prototype[name] = function (
        this: CanvasRenderingContext2D,
        ...args: unknown[]
      ) {
        const style = this.strokeStyle;
        if (typeof style === 'string' && style.startsWith('rgba(188, 230, 255'))
          counter.guideStrokes++;
        original.apply(this, args);
      };
    }
  });
  const guideStrokes = () =>
    page.evaluate(
      () => (window as unknown as { guideStrokes: number }).guideStrokes,
    );
  await page.goto('/?testHooks=1');
  const load = (mode: 'guided' | 'challenge') =>
    page.evaluate((selected) => {
      const hooks = window.__parkingAcademy;
      if (!hooks) throw new Error('Hooks missing');
      hooks.setManualClock(true);
      hooks.loadScenario('perp-rev-right', selected);
      hooks.stepTicks(1);
    }, mode);

  // Guided is the control: it proves the counter sees the aids.
  await load('guided');
  expect(await guideStrokes()).toBeGreaterThan(0);
  await load('challenge');
  const before = await guideStrokes();
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(30));
  expect(await guideStrokes()).toBe(before);

  // No hints and no time limit, past the exam's 18000 ticks.
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(18100));
  expect(await getState(page)).toMatchObject({
    mode: 'challenge',
    hintKey: null,
    outcome: null,
  });

  // Sensors and minimap.
  expect(
    await page.evaluate(() => window.__parkingAcademy?.getParkingSensors()),
  ).toHaveLength(8);
  await page.keyboard.press('v');
  await page.evaluate(() => window.__parkingAcademy?.stepTicks(1));
  await expect(page.locator('.minimap')).toBeVisible();
  await expect(page.getByTestId('sensor-panel')).toBeVisible();
  await page.keyboard.press('v');

  // Both warnings.
  await page.evaluate(() => {
    window.__parkingAcademy?.setVehicleState({
      pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
      gear: 'R',
      v: 0,
      delta: 0,
    });
    window.__parkingAcademy?.stepTicks(1);
  });
  await expect(page.locator('[data-feedback="invasionWarning"]')).toBeVisible();
  await page.evaluate(() =>
    window.__parkingAcademy?.setVehicleState({
      pose: { x: 2.5, y: 2.5, theta: -Math.PI / 2 },
      gear: 'D',
      v: 0,
      delta: 0,
    }),
  );
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => {
    const hooks = window.__parkingAcademy;
    if (!hooks) throw new Error('Hooks missing');
    for (let i = 0; i < 300 && hooks.getState().collisions === 0; i++)
      hooks.stepTicks(1);
  });
  await page.keyboard.up('ArrowUp');
  expect((await getState(page)).collisions).toBe(1);
  await expect(
    page.locator('[data-feedback="collisionWarning"]'),
  ).toBeVisible();
});

for (const id of ['perp-fwd-right', 'ang-rev-left']) {
  test(`the Challenge demo plays the ${id} challenge reference and parks`, async ({
    page,
  }) => {
    const scenario = getScenario(id, { challenge: true });
    const reference = runScript(
      scenario,
      getReferenceScript(scenario.referenceScriptId),
    );
    expect(reference.parked).toBe(true);
    expect(reference.collisions).toBe(0);
    const lastTick = reference.trajectory.length - 1;

    await page.goto('/?testHooks=1');
    // The demo follows the last mode played.
    await playFromMenu(page, id, es.challenge);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: es['menu.quit'] }).click();
    await page.getByRole('button', { name: es['menu.start'] }).click();
    await page
      .getByRole('button', {
        name: es['demo.watchScenario'].replace(
          '{scenario}',
          es[`scenarios.${id}` as keyof typeof es],
        ),
      })
      .click();

    const seek = page.locator('#screens input[type="range"]');
    await expect(seek).toHaveAttribute('max', String(lastTick));
    const caption = page.locator('[data-demo-caption]');
    await page.getByRole('button', { name: es['demo.pause'] }).click();
    for (const event of reference.events) {
      await seek.fill(String(event.tick));
      const last = reference.events.findLast(({ tick }) => tick <= event.tick);
      await expect(caption).toHaveText(
        es[(last ?? event).captionKey as keyof typeof es],
      );
    }

    // At the end the player's car is drawn inside the target spot.
    await seek.fill(String(lastTick));
    const end = reference.trajectory[lastTick]?.state.pose;
    if (!end) throw new Error('Missing final reference state');
    const canvas = page.locator('#game');
    const size = await canvas.evaluate((element: HTMLCanvasElement) => ({
      width: element.width,
      height: element.height,
    }));
    // A point on the bonnet side, clear of the traces along the centre line.
    const point = worldToScreen(
      {
        x: end.x + 0.6 * Math.cos(end.theta) - 0.55 * Math.sin(end.theta),
        y: end.y + 0.6 * Math.sin(end.theta) + 0.55 * Math.cos(end.theta),
      },
      fitCamera(sceneBounds(scenario), size),
    );
    await expect
      .poll(() =>
        canvas.evaluate(
          (element: HTMLCanvasElement, { x, y }) =>
            Array.from(
              element.getContext('2d')?.getImageData(x, y, 1, 1).data ?? [],
            ),
          point,
        ),
      )
      .toEqual([0x32, 0x84, 0xdf, 255]);
  });
}
