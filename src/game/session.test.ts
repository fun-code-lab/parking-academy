import { expect, test } from 'vitest';
import { Session } from './session';
import { getReferenceScript } from '../sim/reference/registry';
import { runScript } from '../sim/reference/runner';
import { getScenario, listScenarios } from '../sim/scenario/catalog';
import { replayAttempt } from '../sim/attempt/recorder';
import { GameLoop } from './loop';
import type { Action } from './input';
const reverseLeft = {
  up: false,
  down: true,
  left: true,
  right: false,
  brake: false,
  center: false,
};
test('restart restores the start pose, gear and timer', () => {
  const session = new Session();
  for (let i = 0; i < 60; i++) session.step(reverseLeft);
  expect(session.elapsed).toBe(1);
  expect(session.simulation.state.gear).toBe('R');
  expect(session.simulation.state.delta).toBeGreaterThan(0);
  session.togglePause();
  session.restart();
  expect(session.simulation.state).toEqual({
    pose: session.scenario.startPose,
    gear: session.scenario.startGear,
    v: 0,
    delta: 0,
  });
  expect(session.elapsed).toBe(0);
  expect(session.simulation.tick).toBe(0);
  expect(session.paused).toBe(false);
});
test('session guards paused steps and allows centring only in guided mode', () => {
  for (const mode of ['guided', 'practice', 'exam'] as const) {
    const session = new Session('perp-rev-left', mode);
    session.step(reverseLeft);
    const delta = session.simulation.state.delta;
    session.togglePause();
    session.step(reverseLeft);
    expect(session.simulation.tick).toBe(1);
    session.togglePause();
    session.step({ ...reverseLeft, down: false, left: false, center: true });
    expect(session.simulation.state.delta).toBe(mode === 'guided' ? 0 : delta);
  }
});

test('session supplies collision obstacles and restart clears contact', () => {
  const session = new Session();
  const forward = { ...reverseLeft, down: false, left: false, up: true };
  for (let tick = 0; tick < 400; tick++) session.step(forward);
  expect(session.simulation.inContact).toBe(true);
  expect(session.simulation.state.v).toBe(0);
  expect(session.simulation.state.pose.x).toBeLessThan(
    session.scenario.bounds.maxX,
  );
  session.restart();
  expect(session.simulation.inContact).toBe(false);
  session.loadScenario('perp-rev-left', 'practice');
  expect(session.simulation.inContact).toBe(false);
});

const idle = { ...reverseLeft, down: false, left: false };
const parkedState = {
  pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
  gear: 'R' as const,
  v: 0,
  delta: 0,
};
test('collision event increments counter and raises warning for 1.5 s', () => {
  const session = new Session();
  session.setVehicleState({
    ...parkedState,
    pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
    gear: 'D',
  });
  const forward = { ...idle, up: true };
  for (let i = 0; i < 300 && session.collisions === 0; i++)
    session.step(forward);
  expect(session.collisions).toBe(1);
  expect(session.collisionWarning).toBe(true);
  session.togglePause();
  for (let i = 0; i < 100; i++) session.step(idle);
  expect(session.collisionWarning).toBe(true);
  session.togglePause();
  for (let i = 0; i < 89; i++) session.step(forward);
  expect(session.collisions).toBe(1);
  expect(session.collisionWarning).toBe(true);
  session.step(forward);
  expect(session.collisionWarning).toBe(false);
  session.restart();
  expect(session.collisions).toBe(0);
  expect(session.invadesNeighbour).toBe(false);
});
test('parked event ends the attempt as success', () => {
  const session = new Session();
  session.setVehicleState(parkedState);
  for (let i = 0; i < 59; i++) session.step(idle);
  expect(session.parked).toBe(false);
  session.step(idle);
  expect(session.parked).toBe(true);
  const final = session.simulation.state;
  session.step({ ...idle, up: true });
  expect(session.simulation.state).toEqual(final);
  expect(session.elapsed).toBe(1);
  session.loadScenario('perp-rev-left', 'exam');
  expect(session.parked).toBe(false);
});
test('invasion feedback follows parking checks in every mode', () => {
  for (const mode of ['guided', 'practice', 'exam'] as const) {
    const session = new Session('perp-rev-right', mode);
    session.setVehicleState({
      ...parkedState,
      pose: { ...parkedState.pose, x: 0.6 },
    });
    expect(session.invadesNeighbour).toBe(true);
    session.setVehicleState(parkedState);
    expect(session.invadesNeighbour).toBe(false);
  }
});

test('collision approach starts clear and can reverse away after impact', () => {
  const session = new Session();
  session.setVehicleState({
    pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
    gear: 'D',
    v: 0,
    delta: 0,
  });
  session.step(idle);
  expect(session.collisions).toBe(0);
  expect(session.simulation.inContact).toBe(false);
  for (let i = 0; i < 300 && session.collisions === 0; i++)
    session.step({ ...idle, up: true });
  const hit = session.simulation.state;
  expect(hit.pose.y).toBeLessThan(4);
  expect(hit.v).toBe(0);
  expect(session.collisions).toBe(1);
  for (let i = 0; i < 89; i++) session.step({ ...idle, up: true });
  expect(session.collisions).toBe(1);
  for (let i = 0; i < 60; i++) session.step({ ...idle, down: true });
  expect(session.simulation.state.pose.y).toBeGreaterThan(hit.pose.y);
  expect(session.simulation.state.v).toBeLessThan(0);
  expect(session.collisions).toBe(1);
  expect(session.simulation.inContact).toBe(false);
  expect(session.collisionWarning).toBe(false);
});

test('exam ends NOT_COMPLETED at the time limit', () => {
  const session = new Session('perp-rev-right', 'exam');
  session.togglePause();
  for (let i = 0; i < 18000; i++) session.step(idle);
  expect(session.elapsed).toBe(0);
  session.togglePause();
  for (let i = 0; i < 17999; i++) session.step(idle);
  expect(session.result).toBeNull();
  session.step(idle);
  expect(session.elapsed).toBe(300);
  expect(session.result?.evaluation).toEqual({
    outcome: 'NOT_COMPLETED',
    score: 0,
  });
  expect(session.result?.record.frames).toHaveLength(18000);
  session.step(reverseLeft);
  expect(session.elapsed).toBe(300);
});

test.each(['guided', 'practice'] as const)('%s has no time limit', (mode) => {
  const session = new Session('perp-rev-right', mode);
  for (let i = 0; i < 18001; i++) session.step(idle);
  expect(session.result).toBeNull();
  expect(session.simulation.tick).toBe(18001);
});

test('finish() ends NOT_COMPLETED and preserves the result until restart', () => {
  const session = new Session();
  session.step(reverseLeft);
  session.togglePause();
  session.finish();
  expect(session.result?.evaluation).toEqual({
    outcome: 'NOT_COMPLETED',
    score: 0,
  });
  expect(session.result?.metrics.ticks).toBe(1);
  const result = session.result;
  session.finish();
  session.togglePause();
  session.step(idle);
  expect(session.result).toEqual(result);
  expect(session.simulation.tick).toBe(1);
  if (!result) throw new Error('Missing result');
  result.record.initialState.pose.x = 999;
  expect(session.result.record.initialState.pose.x).not.toBe(999);
  session.restart();
  expect(session.result).toBeNull();
  expect(session.paused).toBe(false);
  expect(session.hintKey).toBeTruthy();
  session.finish();
  expect(session.result.record.frames).toHaveLength(0);
});

test('parked attempt produces evaluation and diagnosis', () => {
  const session = new Session();
  session.setVehicleState(parkedState);
  for (let i = 0; i < 60; i++) session.step(idle);
  expect(session.result?.evaluation.outcome).toBe('CORRECT');
  expect(session.result?.evaluation.score).toBeGreaterThanOrEqual(90);
  expect(session.result?.diagnosis.length).toBeGreaterThan(0);
  expect(
    session.result?.record.events.filter((event) => event.type === 'PARKED'),
  ).toHaveLength(1);
  expect(session.result?.metrics.seconds).toBe(1);
  expect(session.result?.record.initialState).toEqual(parkedState);
  session.finish();
  expect(session.outcome).toBe('CORRECT');
  expect(session.hintKey).toBeNull();
  session.loadScenario('par-rev-left', 'exam');
  expect(session.result).toBeNull();
  expect(session.hintKey).toBeNull();
});

test.each(['guided', 'practice', 'exam'] as const)(
  'C centres only in guided mode: %s',
  (mode) => {
    const session = new Session('perp-rev-right', mode);
    session.setVehicleState({
      ...parkedState,
      pose: session.scenario.startPose,
      delta: 0.3,
    });
    for (let i = 0; i < 30; i++) session.step({ ...idle, center: true });
    expect(session.simulation.state.delta).toBe(mode === 'guided' ? 0 : 0.3);
  },
);

test.each(['guided', 'practice', 'exam'] as const)(
  '%s gates guidance and invasion warnings',
  (mode) => {
    const session = new Session('perp-rev-right', mode);
    expect(session.hintKey !== null).toBe(mode === 'guided');
    expect(session.guidance?.ghostPose !== undefined).toBe(mode === 'guided');
    session.setVehicleState({
      ...parkedState,
      pose: { ...parkedState.pose, x: 0.6 },
    });
    expect(session.invadesNeighbour).toBe(true);
    expect(session.invasionWarning).toBe(mode !== 'exam');
  },
);

test.each(listScenarios())(
  'reference $id produces clean CORRECT results and replay',
  (scenario) => {
    const session = new Session(scenario.id, 'guided');
    const reference = runScript(
      scenario,
      getReferenceScript(scenario.referenceScriptId),
    );
    for (const frame of reference.frames) session.step(frame);
    const result = session.result;
    if (!result) throw new Error('Missing result');
    expect(result.evaluation.outcome).toBe('CORRECT');
    expect(result.evaluation.score).toBeGreaterThanOrEqual(90);
    expect(result.diagnosis).toEqual([{ code: 'diag.clean', params: {} }]);
    expect(session.simulation.state).toEqual(
      reference.trajectory.at(-1)?.state,
    );
    expect(replayAttempt(result.record)).toEqual(result.record);
    expect(result.metrics.directionChanges).toBe(
      result.referenceMetrics.directionChanges,
    );
  },
);

test('guided reference advances hints and restart restores the initial hint and ghost', () => {
  const session = new Session();
  const first = session.guidance;
  const hints = new Set([session.hintKey]);
  const reference = runScript(
    session.scenario,
    getReferenceScript(session.scenario.referenceScriptId),
  );
  for (const frame of reference.frames) {
    session.step(frame);
    if (session.hintKey) hints.add(session.hintKey);
  }
  expect(hints.size).toBeGreaterThan(3);
  expect(session.outcome).toBe('CORRECT');
  expect(session.guidance).toBeNull();
  session.restart();
  expect(session.guidance).toEqual(first);
  const copy = session.guidance;
  if (!copy?.ghostPose) throw new Error('Missing ghost');
  (copy.ghostPose as { x: number }).x = 999;
  expect(session.guidance).toEqual(first);
});

test('practice reference with manual straightening completes CORRECT', () => {
  const session = new Session('perp-rev-right', 'practice');
  const reference = runScript(
    session.scenario,
    getReferenceScript(session.scenario.referenceScriptId),
  );
  for (const frame of reference.frames) {
    const delta = session.simulation.state.delta;
    session.step(
      frame.center
        ? {
            ...frame,
            center: false,
            left: delta < -1e-12,
            right: delta > 1e-12,
          }
        : frame,
    );
  }
  expect(session.outcome).toBe('CORRECT');
  expect(session.result?.diagnosis).toEqual([
    { code: 'diag.clean', params: {} },
  ]);
  expect(session.hintKey).toBeNull();
});

test('V toggles view; exam hides the minimap', () => {
  const session = new Session();
  let pending: Action[] = [];
  const input = {
    sample: () => ({ ...reverseLeft, down: false, left: false }),
    consumeActions: () => {
      const actions = pending;
      pending = [];
      return actions;
    },
  };
  // Without a router the loop applies the keyboard's V action to the session.
  const loop = new GameLoop(session, input, () => undefined);
  expect(session.view).toBe('top-down');
  expect(session.minimapVisible).toBe(false);
  pending = ['toggleView'];
  loop.stepTicks(0);
  expect(session.view).toBe('first-person');
  expect(session.minimapVisible).toBe(true);
  pending = ['toggleView'];
  loop.stepTicks(0);
  expect(session.view).toBe('top-down');
  expect(session.minimapVisible).toBe(false);

  // The view is a display preference: it never touches the simulation.
  session.toggleView();
  for (let i = 0; i < 30; i++) session.step(reverseLeft);
  const state = session.simulation.state;
  session.toggleView();
  session.toggleView();
  expect(session.simulation.state).toEqual(state);
  expect(session.simulation.tick).toBe(30);
  expect(session.paused).toBe(false);

  for (const [mode, minimap] of [
    ['guided', true],
    ['practice', true],
    ['exam', false],
  ] as const) {
    session.loadScenario('par-rev-left', mode);
    expect(session.view).toBe('first-person');
    expect(session.minimapVisible).toBe(minimap);
    session.restart();
    expect(session.view).toBe('first-person');
    expect(session.minimapVisible).toBe(minimap);
    session.toggleView();
    expect(session.minimapVisible).toBe(false);
    session.toggleView();
  }
});

test('challenge mode loads the challenge geometry with the same target', () => {
  for (const { id } of listScenarios()) {
    const practice = new Session(id, 'practice').scenario;
    const session = new Session(id, 'challenge');
    expect(session.scenario).toEqual(getScenario(id, { challenge: true }));
    expect(session.scenario.target).toEqual(practice.target);
    expect(session.scenario.bounds).not.toEqual(practice.bounds);
    session.finish();
    expect(session.result?.mode).toBe('challenge');
    session.loadScenario(id, 'exam');
    expect(session.scenario).toEqual(practice);
  }
});
