import { Box3, Raycaster, Scene, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { carObb } from '../sim/vehicle/kinematics';
import {
  createDriverCamera,
  DRIVER_EYE,
  updateDriverCamera,
  worldToThree,
} from './driverCamera';
import { attachInterior, createInterior } from './interior';

test('wheel rotation equals delta × steering ratio', () => {
  const interior = createInterior();
  expect(interior.wheelRotation).toBe(0);
  for (const delta of [0.2, -0.35, 0.5, 0]) {
    interior.setSteering(delta);
    expect(interior.wheelRotation).toBeCloseTo(
      delta * DEFAULT_VEHICLE_CONFIG.steeringRatio,
      12,
    );
  }
  interior.dispose();
});

test('interior moves with the camera rig', () => {
  const scene = new Scene();
  const camera = createDriverCamera(16 / 9);
  const interior = createInterior();
  attachInterior(camera, interior);
  scene.add(camera);

  const offsetFromCamera = (): Vector3 => {
    scene.updateMatrixWorld(true);
    const world = interior.dashboard.getWorldPosition(new Vector3());
    return camera.worldToLocal(world);
  };

  updateDriverCamera(camera, { x: 0, y: 0, theta: 0 });
  const first = interior.dashboard.getWorldPosition(new Vector3());
  const localBefore = offsetFromCamera();

  updateDriverCamera(camera, { x: 5, y: -3, theta: 1.1 });
  const localAfter = offsetFromCamera();
  const second = interior.dashboard.getWorldPosition(new Vector3());

  expect(second.distanceTo(first)).toBeGreaterThan(1);
  expect(localAfter.x).toBeCloseTo(localBefore.x, 9);
  expect(localAfter.y).toBeCloseTo(localBefore.y, 9);
  expect(localAfter.z).toBeCloseTo(localBefore.z, 9);
  // Dashboard sits ahead of and below the eye.
  expect(localBefore.z).toBeLessThan(0);
  expect(localBefore.y).toBeLessThan(0);
  interior.dispose();
});

test('dashboard and wheel stay in the lower 25 % of the screen', () => {
  const camera = createDriverCamera(16 / 9);
  const interior = createInterior();
  attachInterior(camera, interior);
  const scene = new Scene();
  scene.add(camera);
  updateDriverCamera(camera, { x: 0, y: 0, theta: 0 });
  scene.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  for (const part of [interior.dashboard, interior.wheel]) {
    const box = new Box3().setFromObject(part, true);
    let top = -Infinity;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const ndc = new Vector3(x, y, z).project(camera);
          top = Math.max(top, ndc.y);
        }
    // NDC y = −0.5 is 25 % up from the bottom edge of the screen.
    expect(top).toBeLessThanOrEqual(-0.5);
  }
  interior.dispose();
});

test('the bonnet ends where the collision footprint ends', () => {
  const camera = createDriverCamera(16 / 9);
  const interior = createInterior();
  attachInterior(camera, interior);
  const scene = new Scene();
  scene.add(camera);
  const pose = { x: 0, y: 0, theta: 0 };
  updateDriverCamera(camera, pose);
  scene.updateMatrixWorld(true);

  const bonnet = interior.group.getObjectByName('bonnet');
  if (!bonnet) throw new Error('no bonnet');
  const box = new Box3().setFromObject(bonnet, true);
  const footprint = carObb(pose, DEFAULT_VEHICLE_CONFIG);
  expect(box.max.x).toBeCloseTo(footprint.cx + footprint.halfL, 6);
  // Three's z is minus the world's y.
  expect((box.min.z + box.max.z) / 2).toBeCloseTo(-footprint.cy, 6);
  expect(box.max.y).toBeLessThan(DRIVER_EYE.height);
  interior.dispose();
});

test('at contact the bonnet hides the bumper and wheels of the car ahead', () => {
  const camera = createDriverCamera(16 / 9);
  const interior = createInterior();
  attachInterior(camera, interior);
  const scene = new Scene();
  scene.add(camera);
  const pose = { x: 0, y: 0, theta: 0 };
  updateDriverCamera(camera, pose);
  scene.updateMatrixWorld(true);

  const footprint = carObb(pose, DEFAULT_VEHICLE_CONFIG);
  const contact = footprint.cx + footprint.halfL;
  const eye = camera.getWorldPosition(new Vector3());
  const hidden = (height: number): boolean => {
    const point = worldToThree(contact, eye.z * -1, height);
    const reach = point.distanceTo(eye);
    const ray = new Raycaster(eye, point.sub(eye).normalize(), 0.05, reach);
    return ray.intersectObject(interior.group, true).length > 0;
  };
  expect(hidden(0.3)).toBe(true);
  expect(hidden(0.6)).toBe(true);
  expect(hidden(1)).toBe(false);
  interior.dispose();
});
