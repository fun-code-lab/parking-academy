import { PerspectiveCamera, Vector3 } from 'three';
import type { Vec2 } from '../sim/math/vec2';
import type { Pose } from '../sim/types';

/** Driver's eye relative to the rear axle, in metres (driver sits on the left). */
export const DRIVER_EYE = Object.freeze({
  height: 1.2,
  left: 0.35,
  forward: 1.1,
});
export const DRIVER_FOV = 70;

/** World (x, y) on the ground becomes Three (x, height, -y); Three's y is up. */
export function worldToThree(x: number, y: number, height = 0): Vector3 {
  return new Vector3(x, height, -y);
}

/** World heading θ maps to a rotation of θ about Three's up axis. */
export function headingToYaw(theta: number): number {
  return theta;
}

export function driverEye(pose: Readonly<Pose>): Vec2 {
  const cos = Math.cos(pose.theta);
  const sin = Math.sin(pose.theta);
  return {
    x: pose.x + DRIVER_EYE.forward * cos - DRIVER_EYE.left * sin,
    y: pose.y + DRIVER_EYE.forward * sin + DRIVER_EYE.left * cos,
  };
}

export function createDriverCamera(aspect = 16 / 9): PerspectiveCamera {
  const camera = new PerspectiveCamera(DRIVER_FOV, aspect, 0.05, 500);
  camera.rotation.order = 'YXZ';
  return camera;
}

/** Place the camera at the eye, looking along the car's heading. */
export function updateDriverCamera(
  camera: PerspectiveCamera,
  pose: Readonly<Pose>,
): void {
  const eye = driverEye(pose);
  camera.position.copy(worldToThree(eye.x, eye.y, DRIVER_EYE.height));
  // A camera looks down its local −z; yaw θ − π/2 turns that onto heading θ.
  camera.rotation.set(0, headingToYaw(pose.theta) - Math.PI / 2, 0);
  camera.updateMatrixWorld();
}
