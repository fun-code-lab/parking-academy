import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import { evaluateParking, ParkingTracker } from '../parking';
import { mirrorPose, mirrorScenario } from '../scenario/mirror';
import { createPerpRevRight } from '../scenario/templates/perpRev';
import { Simulation } from '../simulation';
import { frontAxle } from '../vehicle/kinematics';
import { createReferenceScriptRegistry, getReferenceScript } from './registry';
import { expandScript, mirrorScript, runScript } from './runner';
import type { ReferenceScript } from './types';

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing test fixture value');
  return value;
}

function at<T>(values: readonly T[], index: number): T {
  return required(values.at(index));
}

const fixture: ReferenceScript = {
  id: 'fixture-right',
  segments: [
    {
      ticks: 30,
      input: { up: true, right: true },
      event: { type: 'START_TURN', captionKey: 'fixture.turn' },
    },
    {
      ticks: 45,
      input: { up: true },
      event: { type: 'COUNTER_STEER', captionKey: 'fixture.counter' },
    },
    {
      ticks: 30,
      input: { center: true, brake: true },
      event: { type: 'STRAIGHTEN', captionKey: 'fixture.straighten' },
    },
    {
      ticks: 10,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'fixture.reverse' },
    },
    {
      ticks: 30,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'fixture.drive' },
    },
    {
      ticks: 60,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'fixture.stop' },
    },
  ],
};

describe('reference runner', () => {
  it('expands segments into the right number of frames', () => {
    const frames = expandScript(fixture);
    expect(frames).toHaveLength(205);
    expect(frames[0]).toEqual({
      up: true,
      down: false,
      left: false,
      right: true,
      brake: false,
      center: false,
    });
    expect(frames[29]).toEqual(frames[0]);
    expect(frames[30]).toEqual({ ...frames[0], right: false });
    expect(frames[75]).toEqual({
      up: false,
      down: false,
      left: false,
      right: false,
      brake: true,
      center: true,
    });
    at(frames, 0).right = false;
    expect(at(frames, 1).right).toBe(true);
    expect(at(fixture.segments, 0).input.right).toBe(true);
  });

  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid segment duration %s',
    (ticks) => {
      expect(() =>
        expandScript({ id: 'invalid', segments: [{ ticks, input: {} }] }),
      ).toThrow(RangeError);
    },
  );

  it('labelled events are reported at the segment start tick with pose', () => {
    const scenario = { ...createPerpRevRight(), obstacles: [] };
    const result = runScript(scenario, fixture);
    expect(result.events.map((event) => event.tick)).toEqual([
      0, 30, 75, 105, 115, 145,
    ]);
    for (const [index, event] of result.events.entries()) {
      expect(event.pose).toEqual(at(result.trajectory, event.tick).state.pose);
      expect(event.type).toBe(required(at(fixture.segments, index).event).type);
      expect(event.captionKey).toBe(
        required(at(fixture.segments, index).event).captionKey,
      );
      expect(event.pose).not.toBe(at(result.trajectory, event.tick).state.pose);
    }
    expect(at(result.events, 0).pose).toEqual(scenario.startPose);
    expect(at(result.events, 1).pose).not.toEqual(scenario.startPose);
  });

  it('mirrored script on mirrored scenario gives mirrored trajectory', () => {
    const scenario = createPerpRevRight();
    const right = runScript(scenario, fixture);
    const left = runScript(mirrorScenario(scenario), mirrorScript(fixture));
    expect(left.trajectory).toHaveLength(right.trajectory.length);
    for (const [tick, point] of right.trajectory.entries()) {
      const mirrored = at(left.trajectory, tick);
      expect(mirrored.rear.x).toBeCloseTo(point.rear.x, 12);
      expect(mirrored.rear.y).toBeCloseTo(-point.rear.y, 12);
      expect(mirrored.front.x).toBeCloseTo(point.front.x, 12);
      expect(mirrored.front.y).toBeCloseTo(-point.front.y, 12);
      expect(mirrored.state.pose.theta).toBeCloseTo(
        -point.state.pose.theta,
        12,
      );
      expect(mirrored.state.delta).toBeCloseTo(-point.state.delta, 12);
      expect(mirrored.state.gear).toBe(point.state.gear);
      expect(mirrored.state.v).toBe(point.state.v);
    }
    expect(left.events).toEqual(
      right.events.map((event) => ({ ...event, pose: mirrorPose(event.pose) })),
    );
    expect(left.collisions).toBe(right.collisions);
    expect(left.parked).toBe(right.parked);
    expect(left.parkingCheck).toEqual(right.parkingCheck);
    expect(expandScript(mirrorScript(mirrorScript(fixture)))).toEqual(
      expandScript(fixture),
    );
  });

  it('reports parked and collisions from the real simulation', () => {
    const scenario = createPerpRevRight();
    const idle: ReferenceScript = {
      id: 'idle-right',
      segments: [{ ticks: 60, input: {} }],
    };
    const inSpot = {
      ...scenario,
      startPose: { x: 0, y: -3.85, theta: Math.PI / 2 },
    };
    expect(
      runScript(inSpot, { ...idle, segments: [{ ticks: 59, input: {} }] })
        .parked,
    ).toBe(false);
    const parked = runScript(inSpot, idle);
    expect(parked.parked).toBe(true);
    expect(parked.parkingCheck.allOk).toBe(true);
    expect(parked.collisions).toBe(0);
    expect(runScript(scenario, idle).parked).toBe(false);

    const approach = {
      ...scenario,
      startPose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
    };
    const drive: ReferenceScript = {
      id: 'collision-right',
      segments: [{ ticks: 240, input: { up: true } }],
    };
    const result = runScript(approach, drive);
    expect(result.collisions).toBe(1);
    expect(result.parked).toBe(false);
    expect(result.parkingCheck.allOk).toBe(false);
    expect(at(result.trajectory, -1).state.v).toBe(0);
    expect(
      runScript(mirrorScenario(approach), mirrorScript(drive)).collisions,
    ).toBe(1);
  });

  it('matches direct Simulation and ParkingTracker replay for every tick', () => {
    const scenario = createPerpRevRight();
    const original = JSON.stringify({ scenario, fixture });
    const result = runScript(scenario, fixture);
    const simulation = new Simulation(
      { vehicle: DEFAULT_VEHICLE_CONFIG, physics: DEFAULT_PHYSICS_CONFIG },
      { pose: scenario.startPose, gear: scenario.startGear, v: 0, delta: 0 },
      { centerAllowed: true, obstacles: scenario.obstacles },
    );
    const tracker = new ParkingTracker();
    let collisions = 0;
    expect(result.trajectory).toHaveLength(result.frames.length + 1);
    expect(at(result.trajectory, 0).state).toEqual(simulation.state);
    for (const [index, frame] of result.frames.entries()) {
      const step = simulation.step(frame);
      const check = evaluateParking(scenario, step.state, step.inContact);
      const tracking = tracker.update(check);
      collisions += step.events.filter(
        (event) => event.type === 'COLLISION',
      ).length;
      expect(at(result.trajectory, index + 1).state).toEqual(step.state);
      expect(at(result.trajectory, index + 1).front).toEqual(
        frontAxle(step.state.pose, DEFAULT_VEHICLE_CONFIG.wheelbase),
      );
      if (index === result.frames.length - 1) {
        expect(result.parkingCheck).toEqual(check);
        expect(result.parked).toBe(tracking.parked);
      }
    }
    expect(result.collisions).toBe(collisions);
    expect(JSON.stringify({ scenario, fixture })).toBe(original);
    expect(runScript(scenario, fixture)).toEqual(result);
  });

  it('supports an empty script without advancing time', () => {
    const scenario = createPerpRevRight();
    const result = runScript(scenario, { id: 'empty', segments: [] });
    expect(result.frames).toEqual([]);
    expect(result.events).toEqual([]);
    expect(result.trajectory).toHaveLength(1);
    expect(at(result.trajectory, 0).state.pose).toEqual(scenario.startPose);
    expect(result.parked).toBe(false);
    expect(result.collisions).toBe(0);
    expect(result.parkingCheck).toEqual(
      evaluateParking(scenario, at(result.trajectory, 0).state, false),
    );
  });
});

describe('reference registry', () => {
  it('looks up right scripts and generates left scripts without shared mutable data', () => {
    const lookup = createReferenceScriptRegistry([fixture]);
    expect(lookup('fixture-right')).toEqual(fixture);
    expect(lookup('fixture-left')).toEqual(mirrorScript(fixture));
    const first = lookup('fixture-right');
    expect(first).not.toBe(fixture);
    expect(at(first.segments, 0).input).not.toBe(at(fixture.segments, 0).input);
    expect(at(first.segments, 0).event).not.toBe(at(fixture.segments, 0).event);
    expect(lookup('fixture-right')).not.toBe(first);
    expect(() => lookup('unknown')).toThrow('Unknown reference script');
  });

  it('rejects duplicate or left-hand source scripts', () => {
    expect(() => createReferenceScriptRegistry([fixture, fixture])).toThrow(
      'duplicate',
    );
    expect(() =>
      createReferenceScriptRegistry([mirrorScript(fixture)]),
    ).toThrow('right-hand');
  });

  it('rejects unknown identifiers in the production registry', () => {
    expect(() => getReferenceScript('unknown-scenario')).toThrow(
      'Unknown reference script',
    );
  });
});
