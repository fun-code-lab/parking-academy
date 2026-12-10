import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from './config';
import type { Vec2 } from './math/vec2';
import type { Gear, Pose } from './types';
import { integratePose } from './vehicle/kinematics';

/** Default spacing in metres between predicted samples. */
export const PREDICT_STEP = 0.1;

export interface PredictedPath {
  /** Travelled distance of each sample in metres, from 0 to the full distance. */
  readonly distances: readonly number[];
  /** Rear-axle pose at each sample. */
  readonly axle: readonly Pose[];
  /** Rear-left and rear-right bumper corners at each sample. */
  readonly left: readonly Vec2[];
  readonly right: readonly Vec2[];
}

/** Rear bumper corners of the body for a rear-axle pose. */
export function rearCorners(
  pose: Readonly<Pose>,
  config: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): { left: Vec2; right: Vec2 } {
  const cos = Math.cos(pose.theta);
  const sin = Math.sin(pose.theta);
  const backX = pose.x - config.rearOverhang * cos;
  const backY = pose.y - config.rearOverhang * sin;
  const half = config.width / 2;
  return {
    left: { x: backX - half * sin, y: backY + half * cos },
    right: { x: backX + half * sin, y: backY - half * cos },
  };
}

/**
 * Where the rear corners go if the car travels `distance` metres in `gear`
 * with the steering held at `delta`. Each sample is the simulation's own exact
 * arc (`integratePose`) from the start pose, so the prediction matches the
 * simulated path for constant steering whatever the speed profile.
 */
export function predictPath(
  pose: Readonly<Pose>,
  delta: number,
  distance: number,
  gear: Gear,
  config: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
  step: number = PREDICT_STEP,
): PredictedPath {
  if (!Number.isFinite(distance) || distance < 0)
    throw new RangeError(`Invalid prediction distance: ${String(distance)}`);
  if (!Number.isFinite(step) || step <= 0)
    throw new RangeError(`Invalid prediction step: ${String(step)}`);
  const direction = gear === 'R' ? -1 : 1;
  const count = Math.max(1, Math.ceil(distance / step - 1e-9));
  const distances: number[] = [];
  const axle: Pose[] = [];
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let index = 0; index <= count; index++) {
    const travelled = index === count ? distance : index * step;
    const sample =
      index === 0
        ? { ...pose }
        : integratePose(pose, direction, delta, travelled, config.wheelbase);
    const corners = rearCorners(sample, config);
    distances.push(travelled);
    axle.push(sample);
    left.push(corners.left);
    right.push(corners.right);
  }
  return { distances, axle, left, right };
}
