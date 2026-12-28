import { DEFAULT_VEHICLE_CONFIG } from '../config';
import { angleDiff, degreesToRadians } from '../math/angle';
import { corners, obbIntersects } from '../math/obb';
import { getScenario, listScenarios } from '../scenario/catalog';
import { mirrorPose } from '../scenario/mirror';
import { carObb } from '../vehicle/kinematics';
import { getReferenceScript } from './registry';
import { mirrorScript, runScript } from './runner';
import type { KeyEventType, ScriptResult } from './types';

const ids = [
  'perp-rev-right',
  'perp-rev-left',
  'perp-fwd-right',
  'perp-fwd-left',
] as const;

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing reference sample');
  return value;
}

function event(result: ScriptResult, type: KeyEventType) {
  return required(result.events.find((item) => item.type === type));
}

const cases = ids.map((id) => {
  const scenario = getScenario(id);
  const script = getReferenceScript(scenario.referenceScriptId);
  return { id, scenario, script, result: runScript(scenario, script) };
});

const remainingCases = [
  'par-rev-right',
  'par-rev-left',
  'ang-fwd-right',
  'ang-fwd-left',
  'ang-rev-right',
  'ang-rev-left',
].map((id) => {
  const scenario = getScenario(id);
  const script = getReferenceScript(scenario.referenceScriptId);
  return { id, scenario, script, result: runScript(scenario, script) };
});

describe('parallel and angled reference scripts', () => {
  it.each(remainingCases)('$id parks with 0 collisions', ({ result }) => {
    expect(result.collisions).toBe(0);
    expect(result.parked).toBe(true);
    expect(result.parkingCheck.allOk).toBe(true);
    expect(result.parkingCheck.invadesNeighbour).toBe(false);
    const final = required(result.trajectory.at(-1)).state;
    expect(final.v).toBe(0);
    expect(final.delta).toBe(0);
    for (const point of result.trajectory.slice(-61)) {
      expect(point.state).toEqual(final);
    }
  });

  it.each(remainingCases)(
    '$id stays clear of every obstacle and within the lot throughout',
    ({ scenario, result }) => {
      for (const [tick, point] of result.trajectory.entries()) {
        const box = carObb(point.state.pose, DEFAULT_VEHICLE_CONFIG);
        for (const obstacle of scenario.obstacles) {
          expect(
            obbIntersects(box, obstacle),
            `${scenario.id}: ${obstacle.id} at ${String(tick)}`,
          ).toBe(false);
        }
        for (const corner of corners(box)) {
          expect(corner.x).toBeGreaterThan(scenario.bounds.minX);
          expect(corner.x).toBeLessThan(scenario.bounds.maxX);
          expect(corner.y).toBeGreaterThan(scenario.bounds.minY);
          expect(corner.y).toBeLessThan(scenario.bounds.maxY);
        }
      }
      for (const label of result.events) {
        expect(label.pose).toEqual(
          required(result.trajectory[label.tick]).state.pose,
        );
      }
      expect(required(result.events.at(-1)).type).toBe('STOP');
    },
  );

  it.each(
    remainingCases.filter(({ scenario }) => scenario.manoeuvre === 'parallel'),
  )(
    '$id contains COUNTER_STEER and finishes within 0.55 m of the kerb',
    ({ scenario, result }) => {
      const turn = event(result, 'START_TURN');
      const counter = event(result, 'COUNTER_STEER');
      const correction = event(result, 'GEAR_D');
      const frontCar = required(
        scenario.obstacles.find((item) => item.id === 'neighbour-after'),
      );
      expect(
        scenario.startPose.x - DEFAULT_VEHICLE_CONFIG.rearOverhang,
      ).toBeCloseTo(frontCar.cx - frontCar.halfL);
      expect(turn.pose.x).toBeLessThan(frontCar.cx - frontCar.halfL);
      expect(turn.pose.theta).toBe(0);
      expect(required(result.trajectory[turn.tick]).state.v).toBe(0);
      expect(turn.tick).toBeLessThan(counter.tick);
      expect(counter.tick).toBeLessThan(correction.tick);
      expect(Math.abs(counter.pose.theta)).toBeGreaterThan(
        degreesToRadians(40),
      );
      expect(Math.abs(counter.pose.theta)).toBeLessThan(degreesToRadians(50));
      expect(
        result.events.filter((item) => item.type === 'STRAIGHTEN'),
      ).toHaveLength(2);
      const direction = scenario.side === 'right' ? -1 : 1;
      expect(
        Math.min(
          ...result.trajectory.map((point) => point.state.delta * direction),
        ),
      ).toBe(-DEFAULT_VEHICLE_CONFIG.maxSteer);
      expect(
        Math.max(
          ...result.trajectory.map((point) => point.state.delta * direction),
        ),
      ).toBe(DEFAULT_VEHICLE_CONFIG.maxSteer);
      const final = required(result.trajectory.at(-1)).state;
      const kerb = required(scenario.target.kerbEdge);
      const body = carObb(final.pose, DEFAULT_VEHICLE_CONFIG);
      const nearSide = corners(body)
        .toSorted(
          (a, b) => Math.abs(a.y - kerb.from.y) - Math.abs(b.y - kerb.from.y),
        )
        .slice(0, 2);
      for (const corner of nearSide) {
        expect(Math.abs(corner.y - kerb.from.y)).toBeLessThanOrEqual(0.55);
      }
      expect(Math.abs(body.cx)).toBeLessThan(0.1);
      expect(final.pose.x - correction.pose.x).toBeGreaterThan(0);
      expect(final.pose.x - correction.pose.x).toBeLessThan(1);
      expect(required(result.trajectory[correction.tick]).state.v).toBe(0);
      let previousGear = scenario.startGear;
      let changes = 0;
      for (const [tick, point] of result.trajectory.entries()) {
        if (point.state.gear !== previousGear) {
          expect(required(result.trajectory[tick - 1]).state.v).toBe(0);
          changes++;
        }
        previousGear = point.state.gear;
      }
      expect(changes).toBe(2);
    },
  );

  it.each(
    remainingCases.filter(({ scenario }) => scenario.manoeuvre === 'angled'),
  )(
    '$id approaches the bay and follows one 45-degree arc',
    ({ scenario, result }) => {
      const turn = event(result, 'START_TURN');
      const straighten = event(result, 'STRAIGHTEN');
      expect(turn.tick).toBeLessThan(straighten.tick);
      expect(turn.pose.x).toBeGreaterThan(scenario.startPose.x);
      expect(
        result.events.filter((item) => item.type === 'START_TURN'),
      ).toHaveLength(1);
      expect(
        result.events.filter((item) => item.type === 'STRAIGHTEN'),
      ).toHaveLength(1);
      const sign = Math.sign(scenario.target.requiredHeading);
      let previousHeading = 0;
      for (const point of result.trajectory) {
        const heading = point.state.pose.theta * sign;
        expect(heading).toBeGreaterThanOrEqual(previousHeading);
        previousHeading = heading;
      }
      const final = required(result.trajectory.at(-1)).state;
      expect(
        Math.abs(angleDiff(final.pose.theta, scenario.target.requiredHeading)),
      ).toBeLessThan(degreesToRadians(2));
      if (scenario.entry === 'reverse') {
        const reverse = event(result, 'GEAR_R');
        expect(required(result.trajectory[reverse.tick]).state.v).toBe(0);
        expect(reverse.tick).toBeLessThan(turn.tick);
        expect(reverse.pose.x).toBeGreaterThan(
          Math.max(...scenario.target.polygon.map((point) => point.x)),
        );
        expect(final.gear).toBe('R');
      } else {
        expect(
          result.trajectory.every((point) => point.state.gear === 'D'),
        ).toBe(true);
      }
    },
  );

  it.each(['par-rev', 'ang-fwd', 'ang-rev'])(
    '%s left script and every trajectory sample mirror the right',
    (prefix) => {
      const right = required(
        remainingCases.find((item) => item.id === `${prefix}-right`),
      );
      const left = required(
        remainingCases.find((item) => item.id === `${prefix}-left`),
      );
      expect(left.script).toEqual(mirrorScript(right.script));
      expect(left.result.trajectory).toHaveLength(
        right.result.trajectory.length,
      );
      for (const [tick, point] of right.result.trajectory.entries()) {
        expect(required(left.result.trajectory[tick]).state).toEqual({
          ...point.state,
          pose: mirrorPose(point.state.pose),
          delta: point.state.delta === 0 ? 0 : -point.state.delta,
        });
      }
      expect(left.result.events).toEqual(
        right.result.events.map((label) => ({
          ...label,
          pose: mirrorPose(label.pose),
        })),
      );
    },
  );

  it('all 10 variants have a reference script and park with 0 collisions', () => {
    const scenarios = listScenarios();
    expect(scenarios).toHaveLength(10);
    expect(
      new Set(scenarios.map((scenario) => scenario.referenceScriptId)).size,
    ).toBe(10);
    for (const scenario of scenarios) {
      const script = getReferenceScript(scenario.referenceScriptId);
      expect(script.id).toBe(scenario.id);
      expect(script.segments.length).toBeGreaterThan(0);
      const result = runScript(scenario, script);
      expect(result.parked, scenario.id).toBe(true);
      expect(result.collisions, scenario.id).toBe(0);
      expect(result.parkingCheck.allOk, scenario.id).toBe(true);
    }
  });
});

describe('perpendicular reference scripts', () => {
  it.each(cases)(
    '$id parks with 0 collisions',
    ({ scenario, script, result }) => {
      expect(script.id).toBe(scenario.id);
      expect(result.collisions).toBe(0);
      expect(result.parked).toBe(true);
      expect(result.parkingCheck.allOk).toBe(true);
      expect(result.parkingCheck.invadesNeighbour).toBe(false);
      const final = required(result.trajectory.at(-1)).state;
      expect(final.v).toBe(0);
      expect(final.delta).toBe(0);
      // Include a complete stationary second, with no trailing movement.
      for (const point of result.trajectory.slice(-61)) {
        expect(point.state).toEqual(final);
      }
    },
  );

  it('perpendicular scripts contain START_TURN and STRAIGHTEN events', () => {
    for (const { scenario, result } of cases) {
      const turn = event(result, 'START_TURN');
      const straighten = event(result, 'STRAIGHTEN');
      expect(turn.tick).toBeLessThan(straighten.tick);
      expect(
        result.events.filter((item) => item.type === 'START_TURN'),
      ).toHaveLength(1);
      expect(
        result.events.filter((item) => item.type === 'STRAIGHTEN'),
      ).toHaveLength(1);
      expect(required(result.events.at(-1)).type).toBe('STOP');
      // Allow the finite steering rate to finish the last few degrees.
      expect(
        Math.abs(
          angleDiff(straighten.pose.theta, scenario.target.requiredHeading),
        ),
      ).toBeLessThan(degreesToRadians(12));
      for (const label of result.events) {
        expect(label.pose).toEqual(
          required(result.trajectory[label.tick]).state.pose,
        );
        expect(label.captionKey).toMatch(
          scenario.entry === 'reverse' ? /^ref\.perpRev\./ : /^ref\.perpFwd\./,
        );
      }
    }
  });

  it('final lateral offset ≤ 0.15 m and heading error ≤ 2°', () => {
    for (const { scenario, result } of cases) {
      const pose = required(result.trajectory.at(-1)).state.pose;
      const body = carObb(pose, DEFAULT_VEHICLE_CONFIG);
      const centreX = scenario.target.polygon.reduce(
        (sum, point) => sum + point.x / scenario.target.polygon.length,
        0,
      );
      expect(Math.abs(body.cx - centreX), scenario.id).toBeLessThanOrEqual(
        0.15,
      );
      expect(Math.abs(pose.x - centreX), scenario.id).toBeLessThanOrEqual(0.15);
      expect(
        Math.abs(angleDiff(pose.theta, scenario.target.requiredHeading)),
        scenario.id,
      ).toBeLessThanOrEqual(degreesToRadians(2));
    }
  });

  it.each(cases)(
    '$id follows one clear arc without zig-zagging',
    ({ scenario, result }) => {
      const straighten = event(result, 'STRAIGHTEN');
      const steeringSign = scenario.side === 'right' ? -1 : 1;
      const headingSign = Math.sign(scenario.target.requiredHeading);
      let previousDelta = 0;
      let previousHeading = 0;
      let previousGear = scenario.startGear;
      let changes = 0;
      let maxSteer = 0;
      for (const [tick, point] of result.trajectory.entries()) {
        const { state } = point;
        const steer = state.delta * steeringSign;
        const heading = state.pose.theta * headingSign;
        expect(steer).toBeGreaterThanOrEqual(0);
        if (tick <= straighten.tick)
          expect(steer).toBeGreaterThanOrEqual(previousDelta);
        else expect(steer).toBeLessThanOrEqual(previousDelta);
        expect(heading).toBeGreaterThanOrEqual(previousHeading);
        if (state.gear !== previousGear) {
          changes++;
          expect(required(result.trajectory[tick - 1]).state.v).toBe(0);
        }
        previousGear = state.gear;
        previousHeading = heading;
        previousDelta = steer;
        maxSteer = Math.max(maxSteer, steer);

        // Check the whole swept path, not only the runner's collision counter.
        const box = carObb(state.pose, DEFAULT_VEHICLE_CONFIG);
        for (const obstacle of scenario.obstacles) {
          expect(
            obbIntersects(box, obstacle),
            `${scenario.id}: ${obstacle.id} at ${String(tick)}`,
          ).toBe(false);
        }
        for (const corner of corners(box)) {
          expect(corner.x).toBeGreaterThan(scenario.bounds.minX);
          expect(corner.x).toBeLessThan(scenario.bounds.maxX);
          expect(corner.y).toBeGreaterThan(scenario.bounds.minY);
          expect(corner.y).toBeLessThan(scenario.bounds.maxY);
        }
      }
      expect(maxSteer).toBe(DEFAULT_VEHICLE_CONFIG.maxSteer);
      expect(changes).toBe(scenario.entry === 'reverse' ? 1 : 0);
    },
  );

  it.each(cases)(
    '$id uses the approach reference line before turning',
    ({ scenario, result }) => {
      const nearLine = Math.min(
        ...scenario.target.polygon.map((point) => point.x),
      );
      const farLine = Math.max(
        ...scenario.target.polygon.map((point) => point.x),
      );
      if (scenario.entry === 'reverse') {
        const reverse = event(result, 'GEAR_R');
        expect(required(result.trajectory[reverse.tick]).state.v).toBe(0);
        expect(reverse.tick).toBeLessThan(event(result, 'START_TURN').tick);
        expect(reverse.pose.x).toBeGreaterThan(scenario.startPose.x);
        expect(
          Math.abs(reverse.pose.x - (farLine + farLine - nearLine)),
        ).toBeLessThan(0.15);
      } else {
        const turn = event(result, 'START_TURN');
        const frontBumper =
          turn.pose.x +
          DEFAULT_VEHICLE_CONFIG.length -
          DEFAULT_VEHICLE_CONFIG.rearOverhang;
        expect(Math.abs(frontBumper - nearLine)).toBeLessThan(0.15);
        expect(required(result.trajectory[turn.tick]).state.v).toBeGreaterThan(
          0,
        );
      }
    },
  );

  it.each(['perp-rev', 'perp-fwd'])(
    '%s left script and trajectory mirror the right',
    (prefix) => {
      const right = required(
        cases.find((item) => item.id === `${prefix}-right`),
      );
      const left = required(cases.find((item) => item.id === `${prefix}-left`));
      expect(left.script).toEqual(mirrorScript(right.script));
      expect(left.result.trajectory).toHaveLength(
        right.result.trajectory.length,
      );
      for (const [tick, point] of right.result.trajectory.entries()) {
        expect(required(left.result.trajectory[tick]).state).toEqual({
          ...point.state,
          pose: mirrorPose(point.state.pose),
          delta: point.state.delta === 0 ? 0 : -point.state.delta,
        });
      }
    },
  );
});

const challengeCases = listScenarios({ challenge: true }).map((scenario) => {
  const script = getReferenceScript(scenario.referenceScriptId);
  return {
    id: scenario.id,
    scenario,
    script,
    result: runScript(scenario, script),
  };
});

function directionChanges(result: ScriptResult, startGear: string): number {
  let gear = startGear;
  let changes = 0;
  for (const point of result.trajectory) {
    if (point.state.gear !== gear) changes++;
    gear = point.state.gear;
  }
  return changes;
}

describe('challenge reference scripts', () => {
  it('there are ten challenge scripts, one per challenge scenario', () => {
    expect(challengeCases).toHaveLength(10);
    expect(new Set(challengeCases.map(({ script }) => script.id)).size).toBe(
      10,
    );
    for (const { scenario, script } of challengeCases) {
      expect(script.id).toBe(
        scenario.id.replace(/-(right|left)$/, '-challenge-$1'),
      );
      expect(script.segments.length).toBeGreaterThan(0);
    }
  });

  it.each(challengeCases)(
    'every challenge script parks collision-free within 0.15 m and 2°: $id',
    ({ scenario, result }) => {
      expect(result.collisions).toBe(0);
      expect(result.parked).toBe(true);
      expect(result.parkingCheck.allOk).toBe(true);
      expect(result.parkingCheck.invadesNeighbour).toBe(false);
      // Check the whole swept path, not only the runner's collision counter.
      for (const [tick, point] of result.trajectory.entries()) {
        const box = carObb(point.state.pose, DEFAULT_VEHICLE_CONFIG);
        for (const obstacle of scenario.obstacles) {
          expect(
            obbIntersects(box, obstacle),
            `${scenario.id}: ${obstacle.id} at ${String(tick)}`,
          ).toBe(false);
        }
        for (const corner of corners(box)) {
          expect(corner.x).toBeGreaterThan(scenario.bounds.minX);
          expect(corner.x).toBeLessThan(scenario.bounds.maxX);
          expect(corner.y).toBeGreaterThan(scenario.bounds.minY);
          expect(corner.y).toBeLessThan(scenario.bounds.maxY);
        }
      }
      const final = required(result.trajectory.at(-1)).state;
      expect(final.v).toBe(0);
      expect(final.delta).toBe(0);
      for (const point of result.trajectory.slice(-61)) {
        expect(point.state).toEqual(final);
      }
      const polygon = scenario.target.polygon;
      const centre = polygon.reduce(
        (sum, point) => ({
          x: sum.x + point.x / polygon.length,
          y: sum.y + point.y / polygon.length,
        }),
        { x: 0, y: 0 },
      );
      const heading = scenario.target.requiredHeading;
      const body = carObb(final.pose, DEFAULT_VEHICLE_CONFIG);
      const lateral =
        -(body.cx - centre.x) * Math.sin(heading) +
        (body.cy - centre.y) * Math.cos(heading);
      expect(Math.abs(lateral)).toBeLessThanOrEqual(0.15);
      expect(
        Math.abs(angleDiff(final.pose.theta, heading)),
      ).toBeLessThanOrEqual(degreesToRadians(2));
      for (const label of result.events) {
        expect(label.pose).toEqual(
          required(result.trajectory[label.tick]).state.pose,
        );
      }
      expect(required(result.events.at(-1)).type).toBe('STOP');
    },
  );

  it.each(challengeCases)(
    '$id needs at most 3 direction changes more than its normal reference',
    ({ scenario, result }) => {
      const normal = getScenario(scenario.id);
      const normalResult = runScript(
        normal,
        getReferenceScript(normal.referenceScriptId),
      );
      expect(directionChanges(result, scenario.startGear)).toBeLessThanOrEqual(
        directionChanges(normalResult, normal.startGear) + 3,
      );
    },
  );

  it.each(['perp-rev', 'perp-fwd', 'par-rev', 'ang-fwd', 'ang-rev'])(
    '%s left challenge script and trajectory mirror the right',
    (prefix) => {
      const right = required(
        challengeCases.find((item) => item.id === `${prefix}-right`),
      );
      const left = required(
        challengeCases.find((item) => item.id === `${prefix}-left`),
      );
      expect(left.script).toEqual(mirrorScript(right.script));
      expect(left.result.trajectory).toHaveLength(
        right.result.trajectory.length,
      );
      for (const [tick, point] of right.result.trajectory.entries()) {
        expect(required(left.result.trajectory[tick]).state).toEqual({
          ...point.state,
          pose: mirrorPose(point.state.pose),
          delta: point.state.delta === 0 ? 0 : -point.state.delta,
        });
      }
    },
  );
});
