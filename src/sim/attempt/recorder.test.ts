import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import { getReferenceScript } from '../reference/registry';
import { runScript } from '../reference/runner';
import { getScenario, listScenarios } from '../scenario/catalog';
import type { InputFrame } from '../types';
import { AttemptRecorder, replayAttempt } from './recorder';

const idle: InputFrame = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};

describe('AttemptRecorder', () => {
  it.each(listScenarios())(
    'replaying a record reproduces the final state exactly: $id',
    (scenario) => {
      const reference = runScript(
        scenario,
        getReferenceScript(scenario.referenceScriptId),
      );
      const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
      for (const frame of reference.frames) recorder.step(frame);
      const record = recorder.record;
      expect(record.trajectory).toEqual(reference.trajectory);
      expect(
        record.events.filter((event) => event.type === 'PARKED'),
      ).toHaveLength(1);
      expect(replayAttempt(record)).toEqual(record);
      expect(replayAttempt(record).trajectory.at(-1)?.state).toEqual(
        reference.trajectory.at(-1)?.state,
      );
    },
  );

  it.each(listScenarios({ challenge: true }))(
    'challenge references replay exactly: $id',
    (scenario) => {
      const reference = runScript(
        scenario,
        getReferenceScript(scenario.referenceScriptId),
      );
      const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
      for (const frame of reference.frames) recorder.step(frame);
      const record = recorder.record;
      expect(record.trajectory).toEqual(reference.trajectory);
      expect(
        record.events.filter((event) => event.type === 'PARKED'),
      ).toHaveLength(1);
      expect(
        record.events.filter((event) => event.type === 'COLLISION'),
      ).toHaveLength(0);
      expect(replayAttempt(record)).toEqual(record);
    },
  );

  it('records collision episodes and gear events and reproduces them on replay', () => {
    const scenario = getScenario('perp-rev-right');
    const recorder = new AttemptRecorder(scenario, {
      initialState: {
        pose: { x: 2.5, y: 4, theta: -Math.PI / 2 },
        gear: 'D',
        v: 0,
        delta: 0,
      },
    });
    for (let tick = 0; tick < 240; tick++) recorder.step({ ...idle, up: true });
    expect(
      recorder.record.events.filter((event) => event.type === 'COLLISION'),
    ).toHaveLength(1);
    for (let tick = 0; tick < 120; tick++)
      recorder.step({ ...idle, down: true });
    expect(
      recorder.record.events.some((event) => event.type === 'GEAR_CHANGED'),
    ).toBe(true);
    expect(replayAttempt(recorder.record)).toEqual(recorder.record);
  });

  it('copies caller inputs, configuration, state, scenario and returned snapshots', () => {
    const scenario = { ...getScenario('perp-fwd-right') };
    const config = {
      vehicle: { ...DEFAULT_VEHICLE_CONFIG },
      physics: { ...DEFAULT_PHYSICS_CONFIG },
    };
    const initialState = {
      pose: { ...scenario.startPose },
      gear: scenario.startGear,
      v: 0,
      delta: 0,
    };
    const recorder = new AttemptRecorder(scenario, { config, initialState });
    const input = { ...idle, up: true };
    const result = recorder.step(input);
    const before = recorder.record;
    input.up = false;
    config.vehicle.maxSteer = 0;
    initialState.pose.x = 999;
    result.state.pose.x = 999;
    scenario.startPose = { x: 999, y: 999, theta: 0 };
    const snapshot = recorder.record;
    const first = snapshot.trajectory[0];
    const frame = snapshot.frames[0];
    if (!first || !frame) throw new Error('Missing recorded tick');
    first.state.pose.x = 999;
    frame.up = false;
    expect(recorder.record).toEqual(before);
    recorder.step(idle);
    expect(before.frames).toHaveLength(1);
  });

  it('replays empty attempts and respects centring permission and custom vehicle settings', () => {
    const scenario = getScenario('ang-fwd-right');
    const options = {
      config: {
        vehicle: { ...DEFAULT_VEHICLE_CONFIG, wheelbase: 3, maxSteer: 0.4 },
        physics: { ...DEFAULT_PHYSICS_CONFIG, acceleration: 1 },
      },
      initialState: {
        pose: { ...scenario.startPose },
        v: 0,
        delta: 0.2,
        gear: scenario.startGear,
      },
    };
    const recorder = new AttemptRecorder(scenario, options);
    expect(replayAttempt(recorder.record)).toEqual(recorder.record);
    for (let tick = 0; tick < 60; tick++)
      recorder.step({ ...idle, up: true, center: true });
    expect(recorder.record.trajectory.at(-1)?.state.delta).toBe(0.2);
    expect(replayAttempt(recorder.record)).toEqual(recorder.record);
  });
});
