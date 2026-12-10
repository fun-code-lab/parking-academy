import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import type { InputFrame } from '../types';
import { updateSteering } from './steering';

const config = DEFAULT_VEHICLE_CONFIG;
const idle: Readonly<InputFrame> = Object.freeze({
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
});

it('left increases at the configured rate', () => {
  const custom = { ...config, maxSteer: 0.8, fullLockSeconds: 2 };
  expect(
    updateSteering(0.1, { ...idle, left: true }, 0.25, custom, false),
  ).toBeCloseTo(0.3, 14);
});

it('right decreases at the configured rate', () => {
  expect(
    updateSteering(0, { ...idle, right: true }, 0.1, config, false),
  ).toBeCloseTo((-2 * config.maxSteer * 0.1) / config.fullLockSeconds, 14);
});

it('clamps at max steer', () => {
  expect(updateSteering(0, { ...idle, left: true }, 10, config, false)).toBe(
    config.maxSteer,
  );
  expect(updateSteering(0, { ...idle, right: true }, 10, config, false)).toBe(
    -config.maxSteer,
  );
});

it('holds the angle when keys are released', () => {
  for (const delta of [-0.3, 0, 0.3]) {
    expect(updateSteering(delta, idle, 1, config, true)).toBe(delta);
  }
});

it('holds the angle when both keys are held', () => {
  for (const delta of [-0.3, 0, 0.3]) {
    expect(
      updateSteering(
        delta,
        { ...idle, left: true, right: true },
        1,
        config,
        true,
      ),
    ).toBe(delta);
  }
});

it('center returns to zero without overshoot', () => {
  const step = (2 * config.maxSteer * 0.1) / config.fullLockSeconds;
  for (const sign of [-1, 1]) {
    expect(
      updateSteering(sign * 0.3, { ...idle, center: true }, 0.1, config, true),
    ).toBeCloseTo(sign * (0.3 - step), 14);
    expect(
      updateSteering(sign * 0.01, { ...idle, center: true }, 0.1, config, true),
    ).toBe(0);
  }
  expect(updateSteering(0, { ...idle, center: true }, 1, config, true)).toBe(0);
});

it('center is ignored when not allowed', () => {
  expect(updateSteering(0.3, { ...idle, center: true }, 1, config, false)).toBe(
    0.3,
  );
  expect(
    updateSteering(
      0,
      { ...idle, center: true, left: true },
      0.1,
      config,
      false,
    ),
  ).toBeCloseTo((2 * config.maxSteer * 0.1) / config.fullLockSeconds, 14);
});

it('allowed center takes priority over directional keys', () => {
  expect(
    updateSteering(
      0.01,
      { ...idle, center: true, left: true },
      0.1,
      config,
      true,
    ),
  ).toBe(0);
});

it('full lock to full lock takes 1.5 s (90 ticks)', () => {
  for (const direction of [-1, 1]) {
    let delta = -direction * config.maxSteer;
    const input = { ...idle, left: direction === 1, right: direction === -1 };
    for (let tick = 1; tick <= 90; tick++) {
      delta = updateSteering(
        delta,
        input,
        DEFAULT_PHYSICS_CONFIG.tick,
        config,
        false,
      );
      expect(delta).toBeCloseTo(
        -direction * config.maxSteer +
          (direction * 2 * config.maxSteer * tick) / 90,
        12,
      );
      if (tick < 90) expect(Math.abs(delta)).toBeLessThan(config.maxSteer);
    }
    expect(delta).toBeCloseTo(direction * config.maxSteer, 12);
  }
});
