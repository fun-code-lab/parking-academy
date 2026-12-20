// @vitest-environment happy-dom
import { afterEach, expect, test } from 'vitest';
import { KeyboardInput } from './input';
import { GameLoop } from './loop';
import { Session } from './session';
import { installTestHooks } from './testHooks';
function getHooks() {
  const hooks = window.__parkingAcademy;
  if (!hooks) throw new Error('Hooks missing');
  return hooks;
}

let input: KeyboardInput | undefined;
afterEach(() => {
  input?.dispose();
  delete window.__parkingAcademy;
  window.history.replaceState(null, '', '/');
});
function setup(query = '?testHooks=1') {
  window.history.replaceState(null, '', `/${query}`);
  const session = new Session();
  input = new KeyboardInput();
  const loop = new GameLoop(session, input, () => undefined);
  installTestHooks(session, loop);
  return { session, loop };
}
test('installs hooks only when the query flag is present', () => {
  for (const query of ['', '?testHooks=0', '?testHooks=1']) {
    setup(query);
    if (query === '?testHooks=1') {
      expect(window.__parkingAcademy?.getState()).toEqual({
        ready: true,
        pose: new Session().scenario.startPose,
        speed: 0,
        gear: 'D',
        delta: 0,
        mode: 'guided',
        scenarioId: 'perp-rev-right',
        bounds: new Session().scenario.bounds,
        target: new Session().scenario.target.polygon,
        view: 'top-down',
        collisions: 0,
        parked: false,
        outcome: null,
        hintKey: 'hint.perpRev.approach',
        rearCameraVisible: false,
        mirrorsActive: false,
        mirrorTilt: -10,
        tick: 0,
        elapsed: 0,
        paused: false,
      });
    } else {
      expect(window.__parkingAcademy).toBeUndefined();
    }
    input?.dispose();
  }
});
test('stepTicks advances exactly n ticks', () => {
  const { session, loop } = setup();
  const hooks = getHooks();
  hooks.setManualClock(true);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
  loop.frame(0);
  loop.frame(1000);
  expect(session.simulation.tick).toBe(0);
  hooks.stepTicks(60);
  expect(hooks.getState().tick).toBe(60);
  expect(hooks.getState().elapsed).toBe(1);
  expect(hooks.getState().pose.x).toBeGreaterThan(session.scenario.startPose.x);
  hooks.stepTicks(7);
  expect(session.simulation.tick).toBe(67);
  session.togglePause();
  hooks.stepTicks(60);
  expect(session.simulation.tick).toBe(67);
});
test('loads scenarios, resets the clock and returns detached snapshots', () => {
  setup();
  const hooks = getHooks();
  hooks.stepTicks(10);
  hooks.loadScenario('perp-rev-left', 'practice');
  const state = hooks.getState();
  expect(state).toMatchObject({
    tick: 0,
    elapsed: 0,
    mode: 'practice',
    scenarioId: 'perp-rev-left',
  });
  state.pose.x = 999;
  expect(hooks.getState().pose.x).not.toBe(999);
  expect(() => {
    hooks.loadScenario('missing', 'guided');
  }).toThrow('Unknown scenario');
  expect(hooks.getState().scenarioId).toBe('perp-rev-left');
});
test.each([-1, 0.5, NaN, Infinity])('rejects invalid tick count %s', (n) => {
  setup();
  expect(() => {
    getHooks().stepTicks(n);
  }).toThrow(RangeError);
});

test('vehicle state injection resets feedback and exposes actual parking success', () => {
  setup();
  const hooks = getHooks();
  const state = {
    pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
    gear: 'R' as const,
    v: 0,
    delta: 0,
  };
  hooks.setVehicleState(state);
  state.pose.x = 999;
  expect(hooks.getState().pose.x).toBe(0);
  hooks.stepTicks(60);
  expect(hooks.getState().parked).toBe(true);
  hooks.loadScenario('perp-rev-right', 'guided');
  expect(hooks.getState().parked).toBe(false);
});
test('mirrorsActive comes from the first-person probe', () => {
  const status = [{ name: 'left', lastRenderTick: 3 }] as const;
  let active = false;
  window.history.replaceState(null, '', '/?testHooks=1');
  const session = new Session();
  input = new KeyboardInput();
  const loop = new GameLoop(session, input, () => undefined);
  installTestHooks(session, loop, undefined, {
    mirrorsActive: () => (active ? status : false),
  });
  expect(getHooks().getState().mirrorsActive).toBe(false);
  active = true;
  expect(getHooks().getState().mirrorsActive).toEqual(status);
});
test('rearCameraVisible comes from the first-person probe', () => {
  let visible = false;
  window.history.replaceState(null, '', '/?testHooks=1');
  const session = new Session();
  input = new KeyboardInput();
  const loop = new GameLoop(session, input, () => undefined);
  installTestHooks(session, loop, undefined, {
    rearCameraVisible: () => visible,
  });
  expect(getHooks().getState().rearCameraVisible).toBe(false);
  visible = true;
  expect(getHooks().getState().rearCameraVisible).toBe(true);
});
test('exposes parking sensor readings, or null when they are off', () => {
  const { session } = setup();
  expect(getHooks().getParkingSensors()).toHaveLength(8);
  session.loadScenario('perp-rev-right', 'exam');
  expect(getHooks().getParkingSensors()).toBeNull();
});
