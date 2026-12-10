import { DEFAULT_VEHICLE_CONFIG } from '../config';
import { degreesToRadians } from '../math/angle';
import { getReferenceScript } from '../reference/registry';
import { runScript } from '../reference/runner';
import { getScenario, listScenarios } from '../scenario/catalog';
import type { Gear, InputFrame } from '../types';
import { computeMetrics, detectKeyEvents } from './metrics';
import { AttemptRecorder, type AttemptRecord } from './recorder';

const idle: InputFrame = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};

function steeringRecord(
  samples: readonly (readonly [number, Gear])[],
): AttemptRecord {
  const record = new AttemptRecorder(getScenario('par-rev-right')).record;
  const initial = record.initialState;
  const first = record.trajectory[0];
  if (!first) throw new Error('Missing initial trajectory state');
  return {
    ...record,
    trajectory: [
      first,
      ...samples.map(([fraction, gear]) => ({
        rear: { x: 0, y: 0 },
        front: { x: 2.6, y: 0 },
        state: {
          ...initial,
          gear,
          delta: fraction * DEFAULT_VEHICLE_CONFIG.maxSteer,
        },
      })),
    ],
  };
}

describe('attempt metrics', () => {
  it('counts direction changes including switches while stopped, but not braking or initial R', () => {
    const scenario = {
      ...getScenario('par-rev-right'),
      obstacles: [],
      startGear: 'R' as const,
    };
    const recorder = new AttemptRecorder(scenario);
    expect(computeMetrics(recorder.record).directionChanges).toBe(0);
    recorder.step({ ...idle, up: true });
    recorder.step({ ...idle, brake: true });
    recorder.step({ ...idle, down: true });
    recorder.step({ ...idle, up: true, down: true });
    const metrics = computeMetrics(recorder.record);
    expect(metrics.directionChanges).toBe(2);
    expect(metrics.ticks).toBe(4);
    expect(metrics.seconds).toBe(4 / 60);
    expect(metrics.collisions).toBe(0);
  });

  it('detects START_TURN, COUNTER_STEER, STRAIGHTEN on the parallel reference', () => {
    const scenario = getScenario('par-rev-right');
    const reference = runScript(
      scenario,
      getReferenceScript(scenario.referenceScriptId),
    );
    const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
    for (const frame of reference.frames) recorder.step(frame);
    const events = detectKeyEvents(recorder.record);
    expect(events.map((event) => event.type)).toEqual([
      'START_TURN',
      'STRAIGHTEN',
      'COUNTER_STEER',
      'STRAIGHTEN',
    ]);
    expect(
      events.every((event) => event.gear === 'R' && event.gearSegment === 1),
    ).toBe(true);
    expect(computeMetrics(recorder.record).directionChanges).toBe(2);
  });

  it.each(listScenarios())(
    'matches labelled steering events in order and type: $id',
    (scenario) => {
      const reference = runScript(
        scenario,
        getReferenceScript(scenario.referenceScriptId),
      );
      const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
      for (const frame of reference.frames) recorder.step(frame);
      const actual = detectKeyEvents(recorder.record);
      const expected = reference.events.filter((event) =>
        ['START_TURN', 'COUNTER_STEER', 'STRAIGHTEN'].includes(event.type),
      );
      expect(actual.map((event) => event.type)).toEqual(
        expected.map((event) => event.type),
      );
      for (const [index, event] of actual.entries()) {
        const label = expected[index];
        if (!label) throw new Error('Missing reference event');
        expect(event.tick).toBeGreaterThan(label.tick);
        expect(event.tick - label.tick).toBeLessThanOrEqual(45);
        expect(event.pose).toEqual(
          reference.trajectory[event.tick]?.state.pose,
        );
        expect(event.gear).toBe(reference.trajectory[event.tick]?.state.gear);
      }
    },
  );

  it('uses strict thresholds and hysteresis, retaining turn sign until the gear changes', () => {
    const record = steeringRecord([
      [0.15, 'D'],
      [0.16, 'D'],
      [0.14, 'D'],
      [0.1, 'D'],
      [0.09, 'D'],
      [0.11, 'D'],
      [-0.15, 'D'],
      [-0.16, 'D'],
      [-0.5, 'D'],
      [0, 'D'],
      [0, 'R'],
      [0.2, 'R'],
      [0.6, 'R'],
      [0, 'R'],
    ]);
    expect(
      detectKeyEvents(record).map(({ type, tick, gearSegment }) => ({
        type,
        tick,
        gearSegment,
      })),
    ).toEqual([
      { type: 'START_TURN', tick: 2, gearSegment: 0 },
      { type: 'STRAIGHTEN', tick: 5, gearSegment: 0 },
      { type: 'COUNTER_STEER', tick: 8, gearSegment: 0 },
      { type: 'STRAIGHTEN', tick: 10, gearSegment: 0 },
      { type: 'START_TURN', tick: 12, gearSegment: 1 },
      { type: 'STRAIGHTEN', tick: 14, gearSegment: 1 },
    ]);
  });

  it('detects another same-side turn and direct counter-steer', () => {
    expect(
      detectKeyEvents(
        steeringRecord([
          [0.5, 'D'],
          [0, 'D'],
          [0.5, 'D'],
          [-0.5, 'D'],
        ]),
      ).map((event) => event.type),
    ).toEqual(['START_TURN', 'STRAIGHTEN', 'START_TURN', 'COUNTER_STEER']);
  });

  it.each([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4])(
    'final offset and heading error for a known pose (heading %s)',
    (heading) => {
      const scenario = getScenario('perp-rev-right');
      const error = degreesToRadians(12);
      const theta = heading + 2 * Math.PI + error;
      const shift =
        DEFAULT_VEHICLE_CONFIG.length / 2 - DEFAULT_VEHICLE_CONFIG.rearOverhang;
      const centre = { x: 10, y: -7 };
      const body = {
        x: centre.x - 0.4 * Math.sin(heading),
        y: centre.y + 0.4 * Math.cos(heading),
      };
      const recorder = new AttemptRecorder(
        {
          ...scenario,
          target: {
            polygon: [
              { x: 8, y: -8 },
              { x: 12, y: -8 },
              { x: 12, y: -6 },
              { x: 8, y: -6 },
            ],
            requiredHeading: heading,
          },
        },
        {
          initialState: {
            pose: {
              x: body.x - shift * Math.cos(theta),
              y: body.y - shift * Math.sin(theta),
              theta,
            },
            gear: 'D',
            v: 0,
            delta: 0,
          },
        },
      );
      const metrics = computeMetrics(recorder.record);
      expect(metrics.lateralOffset).toBeCloseTo(0.4, 12);
      expect(metrics.headingError).toBeCloseTo(error, 12);
      expect(metrics.seconds).toBe(0);
      expect(metrics.keyEvents).toEqual([]);
    },
  );

  it('counts recorded collision episodes rather than contact ticks', () => {
    const recorder = new AttemptRecorder(getScenario('perp-rev-right'), {
      initialState: {
        pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
        gear: 'D',
        v: 0,
        delta: 0,
      },
    });
    for (let tick = 0; tick < 240; tick++) recorder.step({ ...idle, up: true });
    expect(computeMetrics(recorder.record).collisions).toBe(1);
  });
});
