import { DEFAULT_PHYSICS_CONFIG } from '../config';
import type { Gear, InputFrame } from '../types';
import { updateLongitudinal } from './longitudinal';

const config = DEFAULT_PHYSICS_CONFIG;
const idle: Readonly<InputFrame> = Object.freeze({
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
});

it('accelerates forward to 6 km/h and stays capped', () => {
  let state = { v: 0, gear: 'D' as Gear };
  for (let tick = 1; tick <= 600; tick++) {
    state = updateLongitudinal(
      state,
      { ...idle, up: true },
      config.tick,
      config,
    );
    expect(state.v).toBeCloseTo(Math.min(6 / 3.6, (0.8 * tick) / 60), 12);
    expect(state.gear).toBe('D');
  }
  expect(state.v).toBe(6 / 3.6);
});

it('reverse is capped at 4 km/h', () => {
  let state = { v: 0, gear: 'R' as Gear };
  for (let tick = 1; tick <= 600; tick++) {
    state = updateLongitudinal(
      state,
      { ...idle, down: true },
      config.tick,
      config,
    );
    expect(state.v).toBeCloseTo(-Math.min(4 / 3.6, (0.8 * tick) / 60), 12);
    expect(state.gear).toBe('R');
  }
  expect(state.v).toBe(-4 / 3.6);
});

it('coasts to exactly zero', () => {
  for (const gear of ['D', 'R'] as const) {
    const sign = gear === 'D' ? 1 : -1;
    let state = { v: sign, gear };
    for (let tick = 0; tick < 120; tick++) {
      const previousSpeed = Math.abs(state.v);
      state = updateLongitudinal(state, idle, config.tick, config);
      expect(Math.abs(state.v)).toBeLessThanOrEqual(previousSpeed);
      expect(state.v * sign).toBeGreaterThanOrEqual(0);
      if (tick === 0) expect(state.v).toBeCloseTo(sign * 0.99, 14);
    }
    expect(state).toMatchObject({ v: 0, gear, gearChanged: false });
    expect(Object.is(state.v, -0)).toBe(false);
  }
});

it('space brake overrides the accelerator', () => {
  for (const gear of ['D', 'R'] as const) {
    const sign = gear === 'D' ? 1 : -1;
    for (const up of [false, true]) {
      const input = { ...idle, up, down: !up, brake: true };
      expect(updateLongitudinal({ v: sign, gear }, input, 0.1, config)).toEqual(
        {
          v: sign * 0.7,
          gear,
          gearChanged: false,
        },
      );
      expect(updateLongitudinal({ v: 0, gear }, input, 1, config)).toEqual({
        v: 0,
        gear,
        gearChanged: false,
      });
    }
  }
});

it('up+down brakes and never changes gear', () => {
  const input = { ...idle, up: true, down: true };
  for (const gear of ['D', 'R'] as const) {
    let state = { v: gear === 'D' ? 1 : -1, gear };
    for (let tick = 0; tick < 120; tick++) {
      const next = updateLongitudinal(state, input, config.tick, config);
      expect(next.gear).toBe(gear);
      expect(next.gearChanged).toBe(false);
      expect(Math.abs(next.v)).toBeLessThanOrEqual(Math.abs(state.v));
      state = next;
    }
    expect(state.v).toBe(0);
  }
});

it('snaps speeds strictly below the configured stopped threshold to zero', () => {
  const custom = { ...config, stoppedSpeed: 0.02 };
  for (const gear of ['D', 'R'] as const) {
    const sign = gear === 'D' ? 1 : -1;
    expect(
      updateLongitudinal({ v: sign * 0.019, gear }, idle, 0, custom).v,
    ).toBe(0);
    expect(
      updateLongitudinal({ v: sign * 0.02, gear }, idle, 0, custom).v,
    ).toBe(sign * 0.02);
  }
});

it('large braking and coasting steps stop without overshoot', () => {
  for (const gear of ['D', 'R'] as const) {
    for (const brake of [false, true]) {
      expect(
        updateLongitudinal(
          { v: gear === 'D' ? 1 : -1, gear },
          { ...idle, brake },
          10,
          config,
        ),
      ).toEqual({ v: 0, gear, gearChanged: false });
    }
  }
});

it('uses custom acceleration, deceleration and speed limits without mutating inputs', () => {
  const custom = Object.freeze({
    ...config,
    acceleration: 2,
    maxSpeedD: 3,
    maxSpeedR: 2,
    coastDeceleration: 0.2,
    brakeDeceleration: 1,
  });
  for (const gear of ['D', 'R'] as const) {
    const sign = gear === 'D' ? 1 : -1;
    const state = Object.freeze({ v: sign, gear });
    const input = Object.freeze({
      ...idle,
      up: gear === 'D',
      down: gear === 'R',
    });
    expect(updateLongitudinal(state, input, 0.25, custom).v).toBe(sign * 1.5);
    expect(updateLongitudinal(state, input, 10, custom).v).toBe(
      sign * (gear === 'D' ? 3 : 2),
    );
    expect(updateLongitudinal(state, idle, 0.5, custom).v).toBe(sign * 0.9);
    expect(
      updateLongitudinal(state, { ...idle, brake: true }, 0.5, custom).v,
    ).toBe(sign * 0.5);
    expect(state).toEqual({ v: sign, gear });
  }
});
