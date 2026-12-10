import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import {
  DRIVER_EYE,
  DRIVER_FOV,
  createDriverCamera,
  updateDriverCamera,
} from './driverCamera';

test('camera follows pose and heading', () => {
  const camera = createDriverCamera(16 / 9);
  expect(camera.fov).toBe(DRIVER_FOV);
  expect(DRIVER_EYE).toEqual({ height: 1.2, left: 0.35, forward: 1.1 });
  const poses = [
    { x: 0, y: 0, theta: 0 },
    { x: 1.5, y: 2.4, theta: Math.PI / 2 },
    { x: -6, y: 4.95, theta: -2.3 },
    { x: 3.75, y: -1, theta: Math.PI },
  ];
  for (const pose of poses) {
    updateDriverCamera(camera, pose);
    const heading = { x: Math.cos(pose.theta), y: Math.sin(pose.theta) };
    // Left of the centre line is the heading rotated +90°.
    const left = { x: -heading.y, y: heading.x };
    const eyeX = pose.x + 1.1 * heading.x + 0.35 * left.x;
    const eyeY = pose.y + 1.1 * heading.y + 0.35 * left.y;
    expect(camera.position.x).toBeCloseTo(eyeX, 12);
    expect(camera.position.y).toBeCloseTo(1.2, 12);
    expect(camera.position.z).toBeCloseTo(-eyeY, 12);
    const direction = camera.getWorldDirection(new Vector3());
    expect(direction.x).toBeCloseTo(heading.x, 9);
    expect(direction.y).toBeCloseTo(0, 9);
    expect(direction.z).toBeCloseTo(-heading.y, 9);
    // Camera "up" stays vertical and its right side is the car's right.
    const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    expect(up.y).toBeCloseTo(1, 9);
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    expect(right.x).toBeCloseTo(-left.x, 9);
    expect(right.z).toBeCloseTo(left.y, 9);
  }
});

test('moving the car moves the camera by the same displacement', () => {
  const camera = createDriverCamera();
  updateDriverCamera(camera, { x: 1, y: 2, theta: 0.3 });
  const before = camera.position.clone();
  updateDriverCamera(camera, { x: 4, y: -1, theta: 0.3 });
  const moved = camera.position.clone().sub(before);
  expect(moved.x).toBeCloseTo(3, 12);
  expect(moved.y).toBeCloseTo(0, 12);
  expect(moved.z).toBeCloseTo(3, 12);
});
