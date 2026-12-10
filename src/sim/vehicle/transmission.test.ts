import { DEFAULT_PHYSICS_CONFIG } from '../config';
import type { InputFrame } from '../types';
import { updateLongitudinal } from './longitudinal';
import { updateTransmission } from './transmission';

const config = DEFAULT_PHYSICS_CONFIG;
const idle: Readonly<InputFrame> = Object.freeze({
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
});

it('opposite arrow brakes, switches at zero, then accelerates the other way', () => {
  for (const gear of ['D', 'R'] as const) {
    const sign = gear === 'D' ? 1 : -1;
    const opposite = gear === 'D' ? 'R' : 'D';
    const input = { ...idle, up: gear === 'R', down: gear === 'D' };
    let state = { v: sign * 0.12, gear };
    for (let tick = 0; tick < 3; tick++) {
      const next = updateLongitudinal(state, input, config.tick, config);
      expect(next.v).toBeCloseTo(
        sign * Math.max(0, 0.12 - 0.05 * (tick + 1)),
        14,
      );
      expect(next.gear).toBe(gear);
      expect(next.gearChanged).toBe(false);
      state = next;
    }
    expect(state.v).toBe(0);
    const switched = updateLongitudinal(state, input, config.tick, config);
    expect(switched.v).toBeCloseTo((-sign * 0.8) / 60, 14);
    expect(switched.gear).toBe(opposite);
    expect(switched.gearChanged).toBe(true);
    const continued = updateLongitudinal(switched, input, config.tick, config);
    expect(continued.v).toBeCloseTo((-sign * 1.6) / 60, 14);
    expect(continued.gearChanged).toBe(false);
  }
});

it('opposite arrow while stopped switches immediately', () => {
  for (const gear of ['D', 'R'] as const) {
    const input = { ...idle, up: gear === 'R', down: gear === 'D' };
    expect(updateTransmission({ v: 0, gear }, input)).toEqual({
      gear: gear === 'D' ? 'R' : 'D',
      gearChanged: true,
      action: 'accelerate',
    });
    const next = updateLongitudinal({ v: 0, gear }, input, config.tick, config);
    expect(next.v).toBeCloseTo(
      (gear === 'D' ? -1 : 1) * config.acceleration * config.tick,
      14,
    );
  }
});

it('gearChanged is true exactly once per switch', () => {
  let state = { v: 0, gear: 'D' as 'D' | 'R' };
  let changes = 0;
  for (const requestedGear of ['R', 'D', 'R'] as const) {
    const input = {
      ...idle,
      up: requestedGear === 'D',
      down: requestedGear === 'R',
    };
    let segmentChanges = 0;
    for (let tick = 0; tick < 180; tick++) {
      const next = updateLongitudinal(state, input, config.tick, config);
      expect(next.gearChanged).toBe(next.gear !== state.gear);
      if (next.gearChanged) {
        expect(state.v).toBe(0);
        changes++;
        segmentChanges++;
      }
      state = next;
    }
    expect(segmentChanges).toBe(1);
    expect(state.gear).toBe(requestedGear);
  }
  expect(changes).toBe(3);
});

it('releasing the opposite arrow at zero keeps the original gear', () => {
  const stopped = updateLongitudinal(
    { v: 0.02, gear: 'D' },
    { ...idle, down: true },
    config.tick,
    config,
  );
  expect(stopped).toEqual({ v: 0, gear: 'D', gearChanged: false });
  expect(updateLongitudinal(stopped, idle, config.tick, config)).toEqual(
    stopped,
  );
});
