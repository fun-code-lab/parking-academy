import type { VehicleConfig } from '../config';
import { normalizeAngle } from '../math/angle';
import type { Obb } from '../math/obb';
import type { Vec2 } from '../math/vec2';
import type { Pose } from '../types';

/** Exact rear-axle motion with constant signed speed and steer over dt. */
export function integratePose(
  pose: Readonly<Pose>,
  v: number,
  delta: number,
  dt: number,
  wheelbase: number,
): Pose {
  const tangent = Math.tan(delta);
  const distance = v * dt;
  if (Math.abs(tangent) <= 1e-9) {
    return {
      x: pose.x + distance * Math.cos(pose.theta),
      y: pose.y + distance * Math.sin(pose.theta),
      theta: normalizeAngle(pose.theta),
    };
  }

  const curvature = tangent / wheelbase;
  const rotation = curvature * distance;
  // Half-angle identities give the exact arc without subtracting nearly
  // equal sines/cosines when the steering angle or tick distance is tiny.
  const chord = (2 * Math.sin(rotation / 2)) / curvature;
  const midpointHeading = pose.theta + rotation / 2;
  return {
    x: pose.x + chord * Math.cos(midpointHeading),
    y: pose.y + chord * Math.sin(midpointHeading),
    theta: normalizeAngle(pose.theta + rotation),
  };
}

export function frontAxle(pose: Readonly<Pose>, wheelbase: number): Vec2 {
  return {
    x: pose.x + wheelbase * Math.cos(pose.theta),
    y: pose.y + wheelbase * Math.sin(pose.theta),
  };
}

/** Player body box, offset from the rear axle towards the front bumper. */
export function carObb(pose: Readonly<Pose>, config: VehicleConfig): Obb {
  const frontOverhang = config.length - config.wheelbase - config.rearOverhang;
  const offset =
    config.wheelbase / 2 + (frontOverhang - config.rearOverhang) / 2;
  return {
    id: 'player',
    cx: pose.x + offset * Math.cos(pose.theta),
    cy: pose.y + offset * Math.sin(pose.theta),
    halfL: config.length / 2,
    halfW: config.width / 2,
    theta: pose.theta,
  };
}
