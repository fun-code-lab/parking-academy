import { DEFAULT_VEHICLE_CONFIG } from './config';
import {
  evaluateGuidancePredicate,
  GuidanceEngine,
  mirrorGuidanceStep,
  referenceEvent,
  type GuidancePredicate,
  type GuidanceStep,
} from './guidance';
import { degreesToRadians } from './math/angle';
import { getReferenceScript } from './reference/registry';
import { runScript } from './reference/runner';
import type { ScriptResult } from './reference/types';
import { getScenario, listScenarios } from './scenario/catalog';
import { mirrorPose, mirrorScenario } from './scenario/mirror';
import type { Scenario } from './scenario/types';
import type { VehicleState } from './types';

const fixtures = listScenarios().map((scenario) => ({
  scenario,
  reference: runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  ),
}));

function finalState(reference: ScriptResult): VehicleState {
  const point = reference.trajectory.at(-1);
  if (!point) throw new Error('Missing final state');
  return point.state;
}

describe('guidance', () => {
  for (const { scenario, reference } of fixtures) {
    it(`driving each reference script walks through every step in order and ends at the final hint: ${scenario.id}`, () => {
      const engine = new GuidanceEngine(scenario, reference);
      const visited: number[] = [];
      for (const [tick, point] of reference.trajectory.entries()) {
        const result = engine.update(point.state);
        expect(
          result.corrective,
          `tick ${String(tick)}, step ${String(result.stepIndex)}`,
        ).toBe(false);
        expect(result.hintKey).toBe(
          scenario.guidance[result.stepIndex]?.hintKey,
        );
        if (visited.at(-1) !== result.stepIndex) visited.push(result.stepIndex);
      }
      expect(visited).toEqual(scenario.guidance.map((_, index) => index));
      expect(engine.update(finalState(reference))).toEqual({
        hintKey: 'hint.complete',
        params: {},
        corrective: false,
        stepIndex: scenario.guidance.length - 1,
      });
    });

    it(`ghost pose is the next key-event pose: ${scenario.id}`, () => {
      const engine = new GuidanceEngine(scenario, reference);
      for (const point of reference.trajectory) {
        const result = engine.update(point.state);
        const marker = scenario.guidance[result.stepIndex]?.marker;
        expect(result.ghostPose).toEqual(
          marker ? referenceEvent(reference, marker).pose : undefined,
        );
      }
    });
  }

  for (const { scenario, reference } of fixtures.filter(
    (item) => item.scenario.side === 'right',
  )) {
    it(`predicates are mirror-invariant (left variant uses the mirrored side): ${scenario.id}`, () => {
      const left = mirrorScenario(scenario);
      const leftReference = runScript(
        left,
        getReferenceScript(left.referenceScriptId),
      );
      const rightEngine = new GuidanceEngine(scenario, reference);
      const leftEngine = new GuidanceEngine(left, leftReference);
      for (const [index, step] of scenario.guidance.entries()) {
        const mirrored = left.guidance[index];
        expect(mirrored).toEqual(mirrorGuidanceStep(step));
        if (!mirrored) throw new Error('Missing mirrored step');
        expect(mirrorGuidanceStep(mirrored)).toEqual(step);
        if (!step.completeWhen || !mirrored.completeWhen) continue;
        for (const point of reference.trajectory) {
          const state = point.state;
          const mirror = {
            ...state,
            pose: mirrorPose(state.pose),
            delta: -state.delta,
          };
          expect(
            evaluateGuidancePredicate(
              step.completeWhen,
              state,
              scenario,
              reference,
            ),
          ).toBe(
            evaluateGuidancePredicate(
              mirrored.completeWhen,
              mirror,
              left,
              leftReference,
            ),
          );
        }
      }
      for (const [tick, point] of reference.trajectory.entries()) {
        const leftPoint = leftReference.trajectory[tick];
        if (!leftPoint) throw new Error('Missing mirrored state');
        const rightResult = rightEngine.update(point.state);
        const leftResult = leftEngine.update(leftPoint.state);
        expect(leftResult.stepIndex).toBe(rightResult.stepIndex);
        expect(leftResult.corrective).toBe(rightResult.corrective);
        expect(leftResult.hintKey).toBe(
          left.guidance[leftResult.stepIndex]?.hintKey,
        );
        expect(leftResult.ghostPose).toEqual(
          rightResult.ghostPose ? mirrorPose(rightResult.ghostPose) : undefined,
        );
      }
      const turn = scenario.guidance.find(
        (step) =>
          step.hintKey === 'hint.turn.reverse.right' ||
          step.hintKey === 'hint.turn.forward.right',
      );
      if (!turn?.completeWhen) throw new Error('Missing directional turn');
      const leftTurn = mirrorGuidanceStep(turn).completeWhen;
      if (!leftTurn) throw new Error('Missing mirrored turn');
      const state = {
        pose: scenario.startPose,
        gear: scenario.entry === 'reverse' ? ('R' as const) : ('D' as const),
        v: 0,
        delta: DEFAULT_VEHICLE_CONFIG.maxSteer,
      };
      expect(
        evaluateGuidancePredicate(leftTurn, state, left, leftReference),
      ).toBe(true);
      expect(
        evaluateGuidancePredicate(
          leftTurn,
          { ...state, delta: -state.delta },
          left,
          leftReference,
        ),
      ).toBe(false);
    });
  }
});

/** Straight path crossing a marker, isolated from the real bay's curved path. */
function straightFixture(gear: 'D' | 'R' = 'D'): {
  scenario: Scenario;
  reference: ScriptResult;
  state: VehicleState;
} {
  const scenario = getScenario('perp-fwd-right');
  const source = runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  );
  const direction = gear === 'D' ? 1 : -1;
  const state: VehicleState = {
    pose: { x: 0, y: 0, theta: 0 },
    gear,
    delta: 0,
    v: direction,
  };
  const trajectory = [-4, 0, 4].map((x) => ({
    rear: { x: x * direction, y: 0 },
    front: { x: x * direction + 2.6, y: 0 },
    state: { ...state, pose: { ...state.pose, x: x * direction } },
  }));
  const reference = {
    ...source,
    trajectory,
    events: [
      {
        type: 'START_TURN' as const,
        tick: 1,
        captionKey: 'ref.test',
        pose: { ...state.pose },
      },
    ],
  };
  return {
    state,
    reference,
    scenario: {
      ...scenario,
      guidance: [
        {
          hintKey: 'hint.test',
          params: { distance: 0.4 },
          marker: { event: 'START_TURN', index: 0 },
          completeWhen: {
            kind: 'nearPoint',
            eventRef: { event: 'START_TURN', index: 0 },
            radius: 0.4,
          },
        },
        { hintKey: 'hint.complete' },
      ],
    },
  };
}

describe('corrective hints and lifecycle', () => {
  it('exposes consecutive satisfied steps one at a time and never moves backwards', () => {
    const { scenario, reference, state } = straightFixture();
    const engine = new GuidanceEngine(
      {
        ...scenario,
        guidance: [
          {
            hintKey: 'hint.first',
            completeWhen: { kind: 'gearIs', gear: 'D' },
          },
          {
            hintKey: 'hint.second',
            completeWhen: { kind: 'gearIs', gear: 'D' },
          },
          { hintKey: 'hint.complete' },
        ],
      },
      reference,
    );
    expect(engine.update(state)).toMatchObject({
      hintKey: 'hint.second',
      stepIndex: 1,
    });
    expect(engine.update(state)).toMatchObject({
      hintKey: 'hint.complete',
      stepIndex: 2,
    });
    expect(engine.update({ ...state, gear: 'R' })).toMatchObject({
      hintKey: 'hint.complete',
      stepIndex: 2,
    });
  });

  it('scenario loads do not share guidance conditions with other loads or templates', () => {
    const first = getScenario('perp-fwd-right');
    const second = getScenario(first.id);
    const other = getScenario('ang-fwd-right');
    const expectedSecond = structuredClone(second);
    const expectedOther = structuredClone(other);
    for (const step of first.guidance) {
      if (step.marker) Object.assign(step.marker, { index: 999 });
      if (step.completeWhen)
        Object.assign(step.completeWhen, { kind: 'stopped' });
    }
    expect(second).toEqual(expectedSecond);
    expect(other).toEqual(expectedOther);
    expect(getScenario(first.id)).toEqual(expectedSecond);
    expect(getScenario(other.id)).toEqual(expectedOther);
  });

  it.each(['D', 'R'] as const)(
    'overshooting the marker gives the corrective hint in %s, even after changing gear',
    (gear) => {
      const { scenario, reference, state } = straightFixture(gear);
      const engine = new GuidanceEngine(scenario, reference);
      const sign = gear === 'D' ? 1 : -1;
      expect(
        engine.update({ ...state, pose: { ...state.pose, x: sign * 1.5 } })
          .corrective,
      ).toBe(false);
      const overshoot = {
        ...state,
        gear: gear === 'D' ? ('R' as const) : ('D' as const),
        pose: { ...state.pose, x: sign * 1.501 },
      };
      expect(engine.update(overshoot)).toMatchObject({
        hintKey: 'hint.corrective.overshoot',
        corrective: true,
        stepIndex: 0,
        ghostPose: state.pose,
      });
      expect(
        engine.update({ ...state, pose: { ...state.pose, x: sign * -2 } }),
      ).toMatchObject({
        hintKey: 'hint.test',
        corrective: false,
        stepIndex: 0,
      });
      expect(engine.update(state)).toMatchObject({
        hintKey: 'hint.complete',
        corrective: false,
        stepIndex: 1,
      });
    },
  );

  it('uses distance to polyline segments, with a strict 1.5 m path threshold and recovery', () => {
    const { scenario, reference, state } = straightFixture();
    const engine = new GuidanceEngine(scenario, reference);
    expect(
      engine.update({ ...state, pose: { ...state.pose, x: -2, y: 1.5 } })
        .corrective,
    ).toBe(false);
    expect(
      engine.update({ ...state, pose: { ...state.pose, x: -2, y: 1.501 } }),
    ).toMatchObject({
      hintKey: 'hint.corrective.path',
      corrective: true,
      stepIndex: 0,
    });
    expect(
      engine.update({ ...state, pose: { ...state.pose, x: -2 } }),
    ).toMatchObject({ hintKey: 'hint.test', corrective: false, stepIndex: 0 });
  });

  it('mirrors corrective hints away from the reference and beyond a rotated reverse marker', () => {
    const { scenario, reference, state } = straightFixture('R');
    const theta = 0.7;
    const rotatePose = (pose: { x: number; y: number }) => ({
      x: pose.x * Math.cos(theta) - pose.y * Math.sin(theta),
      y: pose.x * Math.sin(theta) + pose.y * Math.cos(theta),
      theta,
    });
    const rotated = {
      ...reference,
      events: reference.events.map((event) => ({
        ...event,
        pose: rotatePose(event.pose),
      })),
      trajectory: reference.trajectory.map((point) => ({
        ...point,
        rear: rotatePose(point.rear),
        front: rotatePose(point.front),
        state: { ...point.state, pose: rotatePose(point.state.pose) },
      })),
    };
    const mirrored = {
      ...rotated,
      events: rotated.events.map((event) => ({
        ...event,
        pose: mirrorPose(event.pose),
      })),
      trajectory: rotated.trajectory.map((point) => ({
        ...point,
        rear: mirrorPose({ ...point.rear, theta: 0 }),
        front: mirrorPose({ ...point.front, theta: 0 }),
        state: { ...point.state, pose: mirrorPose(point.state.pose) },
      })),
    };
    for (const pose of [
      { x: -2, y: 0, theta: 0 },
      { x: 2, y: 2, theta: 0 },
    ]) {
      const rightState = { ...state, pose: rotatePose(pose) };
      const right = new GuidanceEngine(scenario, rotated).update(rightState);
      const left = new GuidanceEngine(
        mirrorScenario(scenario),
        mirrored,
      ).update({ ...rightState, pose: mirrorPose(rightState.pose) });
      expect(right.corrective).toBe(true);
      expect(left.hintKey).toBe(right.hintKey);
      expect(left.ghostPose).toEqual(
        right.ghostPose ? mirrorPose(right.ghostPose) : undefined,
      );
    }
  });

  it('snapshots inputs, returns detached ghost/params, advances once, and resets deterministically', () => {
    const { scenario, reference, state } = straightFixture();
    const before = JSON.stringify({ scenario, reference, state });
    const engine = new GuidanceEngine(scenario, reference);
    const approaching = { ...state, pose: { ...state.pose, x: -2 } };
    const first = engine.update(approaching);
    expect(JSON.stringify({ scenario, reference, state })).toBe(before);
    expect(first.params).toEqual({ distance: 0.4 });
    expect(first.ghostPose).not.toBe(reference.events[0]?.pose);
    Object.assign(first.ghostPose ?? {}, { x: 999 });
    Object.assign(first.params, { distance: 999 });
    Object.assign(reference.events[0]?.pose ?? {}, { x: 999 });
    Object.assign(scenario.guidance[0] ?? {}, { hintKey: 'changed' });
    expect(engine.update(approaching)).toMatchObject({
      hintKey: 'hint.test',
      params: { distance: 0.4 },
      ghostPose: state.pose,
    });
    expect(engine.update(state).stepIndex).toBe(1);
    engine.reset();
    expect(engine.update(approaching).stepIndex).toBe(0);
    expect(engine.update(state).stepIndex).toBe(1);
  });

  it('does not complete pending control steps while off the path', () => {
    const { scenario, reference, state } = straightFixture();
    const engine = new GuidanceEngine(
      {
        ...scenario,
        guidance: [
          { hintKey: 'hint.test', completeWhen: { kind: 'gearIs', gear: 'D' } },
          { hintKey: 'hint.complete' },
        ],
      },
      reference,
    );
    expect(
      engine.update({ ...state, pose: { ...state.pose, y: 2 } }),
    ).toMatchObject({ corrective: true, stepIndex: 0 });
    expect(engine.update(state)).toMatchObject({
      corrective: false,
      stepIndex: 1,
    });
  });
});

describe('guidance predicates', () => {
  const scenario = getScenario('perp-rev-right');
  const reference = runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  );
  const state = finalState(reference);
  const check = (predicate: GuidancePredicate, sample = state) =>
    evaluateGuidancePredicate(predicate, sample, scenario, reference);

  it('nearPoint resolves the specified occurrence and uses rear-axle distance in metres', () => {
    const predicate: GuidancePredicate = {
      kind: 'nearPoint',
      eventRef: { event: 'STOP', index: 1 },
      radius: 0.4,
    };
    const pose = referenceEvent(reference, predicate.eventRef).pose;
    expect(
      check(predicate, { ...state, pose: { ...pose, x: pose.x + 0.4 } }),
    ).toBe(true);
    expect(
      check(predicate, { ...state, pose: { ...pose, x: pose.x + 0.401 } }),
    ).toBe(false);
    expect(
      check(predicate, {
        ...state,
        pose: referenceEvent(reference, { event: 'STOP', index: 0 }).pose,
      }),
    ).toBe(false);
    expect(() =>
      referenceEvent(reference, { event: 'STOP', index: 2 }),
    ).toThrow('Missing guidance event');
  });

  it('gearIs distinguishes gears while stationary', () => {
    expect(
      check({ kind: 'gearIs', gear: 'R' }, { ...state, v: 0, gear: 'R' }),
    ).toBe(true);
    expect(
      check({ kind: 'gearIs', gear: 'R' }, { ...state, v: 0, gear: 'D' }),
    ).toBe(false);
  });

  it('steerAtLeast respects fraction, side and configured maximum steering', () => {
    const predicate: GuidancePredicate = {
      kind: 'steerAtLeast',
      fraction: 0.7,
      side: 'left',
    };
    expect(
      check(predicate, {
        ...state,
        delta: DEFAULT_VEHICLE_CONFIG.maxSteer * 0.7,
      }),
    ).toBe(true);
    expect(
      check(predicate, {
        ...state,
        delta: DEFAULT_VEHICLE_CONFIG.maxSteer * 0.69,
      }),
    ).toBe(false);
    expect(
      check(predicate, { ...state, delta: -DEFAULT_VEHICLE_CONFIG.maxSteer }),
    ).toBe(false);
    expect(
      evaluateGuidancePredicate(
        predicate,
        { ...state, delta: 0.35 },
        scenario,
        reference,
        { ...DEFAULT_VEHICLE_CONFIG, maxSteer: 0.5 },
      ),
    ).toBe(true);
  });

  it('steerCentred uses an absolute radian tolerance', () => {
    for (const sign of [-1, 1]) {
      expect(
        check(
          { kind: 'steerCentred', tolerance: 0.01 },
          { ...state, delta: sign * 0.01 },
        ),
      ).toBe(true);
      expect(
        check(
          { kind: 'steerCentred', tolerance: 0.01 },
          { ...state, delta: sign * 0.011 },
        ),
      ).toBe(false);
    }
  });

  it('headingErrorBelow uses target heading, degrees and angle wrapping', () => {
    for (const sign of [-1, 1]) {
      expect(
        check(
          { kind: 'headingErrorBelow', degrees: 5 },
          {
            ...state,
            pose: {
              ...state.pose,
              theta:
                scenario.target.requiredHeading +
                2 * Math.PI +
                sign * degreesToRadians(4.99),
            },
          },
        ),
      ).toBe(true);
      expect(
        check(
          { kind: 'headingErrorBelow', degrees: 5 },
          {
            ...state,
            pose: {
              ...state.pose,
              theta:
                scenario.target.requiredHeading + sign * degreesToRadians(5.01),
            },
          },
        ),
      ).toBe(false);
    }
  });

  it('insideSpot checks the whole body against target geometry', () => {
    expect(check({ kind: 'insideSpot' })).toBe(true);
    expect(
      check({ kind: 'insideSpot' }, { ...state, pose: scenario.startPose }),
    ).toBe(false);
    expect(
      check(
        { kind: 'insideSpot' },
        { ...state, pose: { ...state.pose, x: 1.2 } },
      ),
    ).toBe(false);
  });

  it('stopped requires zero speed and all requires every condition', () => {
    expect(check({ kind: 'stopped' })).toBe(true);
    expect(check({ kind: 'stopped' }, { ...state, v: 0.001 })).toBe(false);
    expect(check({ kind: 'stopped' }, { ...state, v: -0.001 })).toBe(false);
    expect(
      check({
        kind: 'all',
        conditions: [
          { kind: 'stopped' },
          { kind: 'gearIs', gear: state.gear === 'R' ? 'D' : 'R' },
        ],
      }),
    ).toBe(false);
  });

  it('all template conditions contain only event references and spot-relative predicates', () => {
    const inspect = (predicate: GuidancePredicate): void => {
      expect(predicate).not.toHaveProperty('x');
      expect(predicate).not.toHaveProperty('y');
      expect(predicate).not.toHaveProperty('pose');
      if (predicate.kind === 'nearPoint')
        expect(Object.keys(predicate.eventRef).sort()).toEqual([
          'event',
          'index',
        ]);
      if (predicate.kind === 'all') predicate.conditions.forEach(inspect);
    };
    for (const { scenario } of fixtures) {
      expect(scenario.guidance.length).toBeGreaterThan(1);
      for (const step of scenario.guidance)
        if (step.completeWhen) inspect(step.completeWhen);
    }
  });

  it('rejects empty guidance, missing marker events and non-terminal final steps', () => {
    expect(
      () => new GuidanceEngine({ ...scenario, guidance: [] }, reference),
    ).toThrow('final hint');
    const bad: GuidanceStep = {
      hintKey: 'hint.test',
      marker: { event: 'COUNTER_STEER', index: 0 },
    };
    expect(
      () => new GuidanceEngine({ ...scenario, guidance: [bad] }, reference),
    ).toThrow('Missing guidance event');
    expect(
      () =>
        new GuidanceEngine(
          {
            ...scenario,
            guidance: [
              { hintKey: 'hint.test', completeWhen: { kind: 'stopped' } },
            ],
          },
          reference,
        ),
    ).toThrow('final hint');
  });
});
