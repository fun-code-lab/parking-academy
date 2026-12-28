import { DEFAULT_TOLERANCES, DEFAULT_VEHICLE_CONFIG } from './config';
import { degreesToRadians } from './math/angle';
import { corners } from './math/obb';
import { rotate } from './math/vec2';
import { evaluateParking, ParkingTracker } from './parking';
import { mirrorScenario } from './scenario/mirror';
import { createPerpRevRight } from './scenario/templates/perpRev';
import type { Scenario } from './scenario/types';
import type { VehicleState } from './types';
import { carObb } from './vehicle/kinematics';

const scenario = createPerpRevRight();

/** Place the body centre, accounting for the rear-axle pose convention. */
function stateAt(x = 0, y = -2.5, theta = Math.PI / 2, v = 0): VehicleState {
  const offset =
    DEFAULT_VEHICLE_CONFIG.length / 2 - DEFAULT_VEHICLE_CONFIG.rearOverhang;
  return {
    pose: {
      x: x - offset * Math.cos(theta),
      y: y - offset * Math.sin(theta),
      theta,
    },
    v,
    delta: 0,
    gear: 'R',
  };
}

function parallelScenario(): Scenario {
  return {
    ...scenario,
    manoeuvre: 'parallel',
    target: {
      polygon: [
        { x: -3, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 2.4 },
        { x: -3, y: 2.4 },
      ],
      requiredHeading: 0,
      kerbEdge: { from: { x: -3, y: 0 }, to: { x: 3, y: 0 } },
    },
  };
}

describe('parking validation', () => {
  it('centred, aligned, stopped car is parked after 60 ticks', () => {
    const check = evaluateParking(scenario, stateAt(), false);
    expect(check).toEqual({
      insideSpot: true,
      invadesNeighbour: false,
      headingOk: true,
      kerbOk: true,
      stopped: true,
      allOk: true,
    });
    const tracker = new ParkingTracker();
    for (let i = 0; i < 59; i++) tracker.update(check);
    expect(tracker.update(check)).toEqual({
      parked: true,
      stationaryTicks: 60,
      events: [{ type: 'PARKED', tick: 60 }],
    });
  });

  it('not parked before 60 stationary ticks', () => {
    const tracker = new ParkingTracker();
    const check = evaluateParking(scenario, stateAt(), false);
    for (let i = 1; i < 60; i++) {
      expect(tracker.update(check)).toEqual({
        parked: false,
        stationaryTicks: i,
        events: [],
      });
    }
  });

  it('heading error of 6° fails, 4° passes', () => {
    for (const sign of [-1, 1]) {
      const passing = stateAt(
        0,
        -2.5,
        Math.PI / 2 + sign * degreesToRadians(4),
      );
      const failing = stateAt(
        0,
        -2.5,
        Math.PI / 2 + sign * degreesToRadians(6),
      );
      expect(evaluateParking(scenario, passing, false).allOk).toBe(true);
      const check = evaluateParking(scenario, failing, false);
      expect(check.insideSpot).toBe(true);
      expect(check.headingOk).toBe(false);
      expect(check.allOk).toBe(false);
    }
  });

  it('one corner 10 cm outside fails; 4 cm passes (tolerance 5 cm)', () => {
    const theta = Math.PI / 2 + degreesToRadians(4);
    const rightmost = Math.max(
      ...corners(
        carObb(stateAt(0, -2.5, theta).pose, DEFAULT_VEHICLE_CONFIG),
      ).map((p) => p.x),
    );
    for (const [outside, expected] of [
      [0.1, false],
      [0.04, true],
    ] as const) {
      const state = stateAt(1.25 + outside - rightmost, -2.5, theta);
      const outsideCorners = corners(
        carObb(state.pose, DEFAULT_VEHICLE_CONFIG),
      ).filter((p) => p.x > 1.25);
      expect(outsideCorners).toHaveLength(1);
      expect(evaluateParking(scenario, state, false).insideSpot).toBe(expected);
      expect(evaluateParking(scenario, state, false).allOk).toBe(expected);
    }
  });

  it('parallel: 0.60 m from kerb fails, 0.50 m passes', () => {
    for (const [gap, expected] of [
      [0.6, false],
      [0.5, true],
      [0.55, true],
    ] as const) {
      const check = evaluateParking(
        parallelScenario(),
        stateAt(0, 0.9 + gap, 0),
        false,
      );
      expect(check.insideSpot).toBe(true);
      expect(check.kerbOk).toBe(expected);
      expect(check.allOk).toBe(expected);
    }
  });

  it('reverse entry requires nose towards the aisle', () => {
    expect(evaluateParking(scenario, stateAt(), false).allOk).toBe(true);
    const check = evaluateParking(
      scenario,
      stateAt(0, -2.5, -Math.PI / 2),
      false,
    );
    expect(check.insideSpot).toBe(true);
    expect(check.headingOk).toBe(false);
    expect(check.allOk).toBe(false);
  });

  it('invadesNeighbour true when crossing a side line', () => {
    for (const sign of [-1, 1]) {
      expect(
        evaluateParking(scenario, stateAt(sign * 0.45), false).invadesNeighbour,
      ).toBe(true);
      expect(
        evaluateParking(scenario, stateAt(sign * 0.39), false).invadesNeighbour,
      ).toBe(false);
    }
  });

  it('distinguishes the aisle from a neighbouring spot', () => {
    const check = evaluateParking(scenario, stateAt(0, 1), false);
    expect(check.insideSpot).toBe(false);
    expect(check.invadesNeighbour).toBe(false);
    expect(
      evaluateParking(scenario, stateAt(3, 3), false).invadesNeighbour,
    ).toBe(false);
  });

  it('detects front/back neighbour invasion in parallel bays', () => {
    for (const sign of [-1, 1]) {
      expect(
        evaluateParking(parallelScenario(), stateAt(sign * 1.1, 1.15, 0), false)
          .invadesNeighbour,
      ).toBe(true);
    }
  });

  it('rejects contact even when every reported geometric condition passes', () => {
    const check = evaluateParking(scenario, stateAt(), true);
    expect(
      check.insideSpot && check.headingOk && check.kerbOk && check.stopped,
    ).toBe(true);
    expect(check.allOk).toBe(false);
    const tracker = new ParkingTracker();
    for (let i = 0; i < 120; i++)
      expect(tracker.update(check).parked).toBe(false);
  });

  it.each([0.001, -0.001])(
    'requires exactly zero speed (%s m/s is moving)',
    (v) => {
      const check = evaluateParking(
        scenario,
        stateAt(0, -2.5, Math.PI / 2, v),
        false,
      );
      expect(check.stopped).toBe(false);
      expect(check.allOk).toBe(false);
    },
  );

  it('resets stationary duration after movement in either direction', () => {
    for (const v of [-0.001, 0.001]) {
      const tracker = new ParkingTracker();
      const stopped = evaluateParking(scenario, stateAt(), false);
      for (let i = 0; i < 59; i++) tracker.update(stopped);
      expect(
        tracker.update(
          evaluateParking(scenario, stateAt(0, -2.5, Math.PI / 2, v), false),
        ).stationaryTicks,
      ).toBe(0);
      for (let i = 0; i < 59; i++)
        expect(tracker.update(stopped).parked).toBe(false);
      expect(tracker.update(stopped).events).toEqual([
        { type: 'PARKED', tick: 120 },
      ]);
    }
  });

  it('emits PARKED once and reset starts a new attempt', () => {
    const tracker = new ParkingTracker();
    const check = evaluateParking(scenario, stateAt(), false);
    for (let attempt = 0; attempt < 2; attempt++) {
      const events = [];
      for (let i = 0; i < 120; i++)
        events.push(...tracker.update(check).events);
      expect(events).toEqual([{ type: 'PARKED', tick: 60 }]);
      expect(
        tracker.update(evaluateParking(scenario, stateAt(0, -2.5, 0, 1), false))
          .parked,
      ).toBe(true);
      tracker.reset();
    }
  });

  it('uses configured geometry and all tolerances', () => {
    const vehicle = { ...DEFAULT_VEHICLE_CONFIG, width: 2.6 };
    expect(
      evaluateParking(scenario, stateAt(), false, { vehicle }).insideSpot,
    ).toBe(true);
    expect(
      evaluateParking(scenario, stateAt(), false, {
        vehicle,
        tolerances: { ...DEFAULT_TOLERANCES, position: 0.01 },
      }).insideSpot,
    ).toBe(false);
    expect(
      evaluateParking(
        scenario,
        stateAt(0, -2.5, Math.PI / 2 + degreesToRadians(4)),
        false,
        { tolerances: { ...DEFAULT_TOLERANCES, angle: degreesToRadians(3) } },
      ).headingOk,
    ).toBe(false);
    expect(
      evaluateParking(parallelScenario(), stateAt(0, 1.15, 0), false, {
        tolerances: { ...DEFAULT_TOLERANCES, kerbDistance: 0.2 },
      }).kerbOk,
    ).toBe(false);
    const tracker = new ParkingTracker({
      ...DEFAULT_TOLERANCES,
      stoppedSeconds: 0.5,
    });
    const check = evaluateParking(scenario, stateAt(), false);
    for (let i = 0; i < 29; i++)
      expect(tracker.update(check).parked).toBe(false);
    expect(tracker.update(check).events).toEqual([
      { type: 'PARKED', tick: 30 },
    ]);
  });

  it('accepts inclusive angle/position boundaries and wrapped headings', () => {
    expect(
      evaluateParking(
        scenario,
        stateAt(0, -2.5, Math.PI / 2 + degreesToRadians(5)),
        false,
      ).headingOk,
    ).toBe(true);
    expect(evaluateParking(scenario, stateAt(0.4), false).allOk).toBe(true);
    expect(
      evaluateParking(
        scenario,
        stateAt(0, -2.5, Math.PI / 2 + 2 * Math.PI),
        false,
      ).headingOk,
    ).toBe(true);
  });

  it('uses required heading for forward entries', () => {
    const forward = {
      ...scenario,
      entry: 'forward' as const,
      target: { ...scenario.target, requiredHeading: -Math.PI / 2 },
    };
    expect(
      evaluateParking(forward, stateAt(0, -2.5, -Math.PI / 2), false).allOk,
    ).toBe(true);
    expect(evaluateParking(forward, stateAt(), false).headingOk).toBe(false);
  });

  it('preserves checks under mirroring and rotation for angled bays', () => {
    const mirrored = mirrorScenario(scenario);
    expect(
      evaluateParking(mirrored, stateAt(0, 2.5, -Math.PI / 2), false).allOk,
    ).toBe(true);
    const rotation = -Math.PI / 4;
    const angled: Scenario = {
      ...scenario,
      manoeuvre: 'angled',
      target: {
        polygon: scenario.target.polygon.map((p) => rotate(p, rotation)),
        requiredHeading: Math.PI / 4,
      },
    };
    for (const x of [0, 0.45]) {
      const centre = rotate({ x, y: -2.5 }, rotation);
      expect(
        evaluateParking(
          angled,
          stateAt(centre.x, centre.y, Math.PI / 4),
          false,
        ),
      ).toEqual(evaluateParking(scenario, stateAt(x), false));
    }
  });

  it('requires both kerb-side endpoints to be close and valid kerb geometry', () => {
    const parallel = parallelScenario();
    const check = evaluateParking(
      parallel,
      // One end of the car is within the limit, the other is not.
      stateAt(0, 1.35, degreesToRadians(4)),
      false,
    );
    expect(check.insideSpot).toBe(true);
    expect(check.headingOk).toBe(true);
    expect(check.kerbOk).toBe(false);
    expect(
      evaluateParking(
        { ...parallel, target: { ...parallel.target, kerbEdge: undefined } },
        stateAt(0, 1.15, 0),
        false,
      ).kerbOk,
    ).toBe(false);
    const mirrored = mirrorScenario(parallel);
    expect(evaluateParking(mirrored, stateAt(0, -1.15, 0), false).allOk).toBe(
      true,
    );
  });
});
