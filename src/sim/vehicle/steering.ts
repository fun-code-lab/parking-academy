import type { VehicleConfig } from '../config';
import type { InputFrame } from '../types';

/** Left is positive; guided centring takes priority over directional input. */
export function updateSteering(
  delta: number,
  input: Readonly<InputFrame>,
  dt: number,
  config: VehicleConfig,
  centerAllowed: boolean,
): number {
  const step = ((2 * config.maxSteer) / config.fullLockSeconds) * dt;
  let next = delta;

  if (input.center && centerAllowed) {
    next = delta > 0 ? Math.max(0, delta - step) : Math.min(0, delta + step);
  } else if (input.left !== input.right) {
    next += input.left ? step : -step;
  }

  return Math.max(-config.maxSteer, Math.min(config.maxSteer, next));
}
