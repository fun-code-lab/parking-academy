import type { PhysicsConfig } from '../config';
import type { Gear, InputFrame } from '../types';
import { updateTransmission, type LongitudinalState } from './transmission';

export interface LongitudinalUpdate {
  v: number;
  gear: Gear;
  gearChanged: boolean;
}

/** Signed speed in m/s; braking and coasting cannot cross zero. */
export function updateLongitudinal(
  state: LongitudinalState,
  input: Readonly<InputFrame>,
  dt: number,
  config: PhysicsConfig,
): LongitudinalUpdate {
  const { gear, gearChanged, action } = updateTransmission(state, input);
  let v: number;
  if (action === 'accelerate') {
    const limit = gear === 'D' ? config.maxSpeedD : config.maxSpeedR;
    const speed = Math.min(limit, Math.abs(state.v) + config.acceleration * dt);
    v = gear === 'D' ? speed : -speed;
  } else {
    const rate =
      action === 'brake' ? config.brakeDeceleration : config.coastDeceleration;
    v = Math.sign(state.v) * Math.max(0, Math.abs(state.v) - rate * dt);
  }

  if (Math.abs(v) < config.stoppedSpeed || v === 0) v = 0;
  return { v, gear, gearChanged };
}
