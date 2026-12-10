import {
  Box3,
  Mesh,
  Vector3,
  type Camera,
  type Line,
  type Object3D,
  type WebGLRenderTarget,
} from 'three';
import { expect, test, vi } from 'vitest';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { predictPath } from '../sim/predict';
import type { Pose, VehicleState } from '../sim/types';
import { createDriverCamera, worldToThree } from './driverCamera';
import { COCKPIT_LAYER, createMirrors } from './mirrors';
import {
  DISTANCE_LINES,
  DYNAMIC_LINE_LENGTH,
  REAR_CAMERA,
  REAR_CAMERA_TARGET,
  REAR_GUIDE_LAYER,
  createRearCamera,
  overlayRect,
  type RearCameraRenderer,
} from './rearCamera';
import { buildScene } from './scene';
import { getScenario } from '../sim/scenario/catalog';

const vehicle = DEFAULT_VEHICLE_CONFIG;

function state(
  gear: VehicleState['gear'],
  v: number,
  delta = 0,
  pose: Pose = { x: 1, y: 2, theta: 0.4 },
): VehicleState {
  return { pose, v, delta, gear };
}

function linePoints(line: Line): Vector3[] {
  const attribute = line.geometry.getAttribute('position');
  return Array.from(
    { length: attribute.count },
    (_, index) =>
      new Vector3(
        attribute.getX(index),
        attribute.getY(index),
        attribute.getZ(index),
      ),
  );
}

/** Ground points in Three coordinates, as the guide lines are written. */
function onGround(points: readonly { x: number; y: number }[]): Vector3[] {
  return points.map((point) => worldToThree(point.x, point.y, 0.02));
}

function expectSamePoints(actual: Vector3[], expected: Vector3[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((point, index) => {
    const other = expected[index];
    if (!other) throw new Error('missing point');
    // Float32 buffers: millimetre-level agreement is exact for rendering.
    expect(point.distanceTo(other)).toBeLessThan(1e-5);
  });
}

function mockRenderer() {
  const previous = { isPrevious: true } as never;
  const calls: string[] = [];
  const renderer: RearCameraRenderer = {
    getRenderTarget: () => previous,
    setRenderTarget: vi.fn((target: WebGLRenderTarget | null) => {
      calls.push(target === previous ? 'restore' : 'target');
    }),
    render: vi.fn((_scene: Object3D, camera: Camera) => {
      calls.push(`render:${camera.name || camera.type}`);
    }),
    setViewport: vi.fn(() => {
      calls.push('viewport');
    }),
    setScissor: vi.fn(() => {
      calls.push('scissor');
    }),
    setScissorTest: vi.fn((on: boolean) => {
      calls.push(`scissorTest:${String(on)}`);
    }),
  };
  return { renderer, calls };
}

test('visible in R even when stopped, hidden in D', () => {
  const rear = createRearCamera();
  const world = buildScene(getScenario('perp-rev-right'));
  world.scene.add(rear.guides);
  const { renderer, calls } = mockRenderer();
  expect(rear.visible).toBe(false);

  // Selecting R shows it at once, before the car moves.
  rear.update(state('R', 0));
  expect(rear.visible).toBe(true);
  expect(rear.guides.visible).toBe(true);
  rear.render(renderer, world.scene, 1280, 720);
  expect(calls).toEqual([
    'target',
    'render:rear-camera',
    'restore',
    'viewport',
    'scissor',
    'scissorTest:true',
    'render:OrthographicCamera',
    'scissorTest:false',
    'viewport',
  ]);
  // The overlay goes to the top-right corner and the viewport is restored.
  const rect = overlayRect(1280, 720);
  expect(renderer.setViewport).toHaveBeenNthCalledWith(
    1,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
  );
  expect(renderer.setViewport).toHaveBeenLastCalledWith(0, 0, 1280, 720);

  rear.update(state('R', -0.8));
  expect(rear.visible).toBe(true);

  // Selecting D hides it, even while still rolling.
  calls.length = 0;
  rear.update(state('D', 0));
  expect(rear.visible).toBe(false);
  expect(rear.guides.visible).toBe(false);
  rear.render(renderer, world.scene, 1280, 720);
  expect(calls).toEqual([]);
  rear.update(state('D', 0.5));
  expect(rear.visible).toBe(false);
  world.dispose();
  rear.dispose();
});

test('dynamic lines update when delta changes', () => {
  const rear = createRearCamera();
  const pose: Pose = { x: -2, y: 3, theta: 1.1 };
  rear.update(state('R', 0, 0, pose));
  const straightLeft = linePoints(rear.dynamicLines.left);
  const straightRight = linePoints(rear.dynamicLines.right);
  const distances = rear.distanceLines.map(linePoints);
  // The lines are exactly the simulation's prediction for the current delta.
  const straight = predictPath(pose, 0, DYNAMIC_LINE_LENGTH, 'R', vehicle);
  expectSamePoints(straightLeft, onGround(straight.left));
  expectSamePoints(straightRight, onGround(straight.right));

  const delta = 0.4;
  rear.update(state('R', 0, delta, pose));
  const turnedLeft = linePoints(rear.dynamicLines.left);
  const turnedRight = linePoints(rear.dynamicLines.right);
  const turned = predictPath(pose, delta, DYNAMIC_LINE_LENGTH, 'R', vehicle);
  expectSamePoints(turnedLeft, onGround(turned.left));
  expectSamePoints(turnedRight, onGround(turned.right));
  // The far ends really move (by tens of centimetres over 3 m)…
  const end = (points: Vector3[]) => points[points.length - 1] ?? new Vector3();
  expect(end(turnedLeft).distanceTo(end(straightLeft))).toBeGreaterThan(0.3);
  expect(end(turnedRight).distanceTo(end(straightRight))).toBeGreaterThan(0.3);
  // …while the distance lines stay put: straight back at 0.5, 1 and 2 m,
  // spanning the car's width.
  expect(rear.distanceLines.map(linePoints)).toEqual(distances);
  DISTANCE_LINES.forEach((distance, index) => {
    const path = predictPath(pose, 0, distance, 'R', vehicle);
    const points = distances[index] ?? [];
    expectSamePoints(
      points,
      onGround([
        path.left[path.left.length - 1] ?? { x: NaN, y: NaN },
        path.right[path.right.length - 1] ?? { x: NaN, y: NaN },
      ]),
    );
    const [a, b] = points;
    if (!a || !b) throw new Error('missing distance line');
    expect(a.distanceTo(b)).toBeCloseTo(vehicle.width, 5);
  });
  rear.dispose();
});

test('camera sits on the rear bumper, looks back and down with a wide view', () => {
  const rear = createRearCamera();
  const pose: Pose = { x: 4, y: -1, theta: -0.7 };
  rear.update(state('R', 0, 0, pose));
  const camera = rear.camera;
  const bumper = worldToThree(
    pose.x - vehicle.rearOverhang * Math.cos(pose.theta),
    pose.y - vehicle.rearOverhang * Math.sin(pose.theta),
    REAR_CAMERA.height,
  );
  expect(
    camera.getWorldPosition(new Vector3()).distanceTo(bumper),
  ).toBeLessThan(1e-9);
  const back = new Vector3(-Math.cos(pose.theta), 0, Math.sin(pose.theta));
  const look = camera.getWorldDirection(new Vector3());
  expect(Math.asin(-look.y)).toBeCloseTo((25 * Math.PI) / 180, 9);
  expect(look.clone().setY(0).normalize().dot(back)).toBeCloseTo(1, 9);
  // 120° across, on a 16:9 target no larger than 480×270.
  const horizontal =
    2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  expect((horizontal * 180) / Math.PI).toBeCloseTo(120, 9);
  expect(rear.target.width).toBeLessThanOrEqual(480);
  expect(rear.target.height).toBeLessThanOrEqual(270);
  expect(camera.aspect).toBeCloseTo(
    REAR_CAMERA_TARGET.width / REAR_CAMERA_TARGET.height,
    12,
  );
  // Every distance line, and the trajectory lines from 0.5 m on, are in
  // front of the camera and inside its picture (like a real camera, it cannot
  // see the ground right under the bumper).
  camera.updateMatrixWorld();
  const visiblePoints = [
    ...rear.distanceLines.flatMap(linePoints),
    ...linePoints(rear.dynamicLines.left).slice(5),
    ...linePoints(rear.dynamicLines.right).slice(5),
  ];
  expect(visiblePoints.length).toBeGreaterThan(40);
  for (const point of visiblePoints) {
    const ndc = point.clone().project(camera);
    expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1);
    expect(ndc.z).toBeLessThan(1);
  }
  rear.dispose();
});

test('guide lines are seen by the rear camera only; the image is mirrored', () => {
  const rear = createRearCamera();
  const driver = createDriverCamera();
  driver.layers.enable(COCKPIT_LAYER);
  const mirrors = createMirrors();
  expect(rear.camera.layers.isEnabled(0)).toBe(true);
  expect(rear.camera.layers.isEnabled(REAR_GUIDE_LAYER)).toBe(true);
  expect(rear.camera.layers.isEnabled(COCKPIT_LAYER)).toBe(false);
  rear.guides.traverse((object) => {
    if (object === rear.guides) return;
    expect(object.layers.test(rear.camera.layers)).toBe(true);
    expect(object.layers.test(driver.layers)).toBe(false);
    for (const mirror of mirrors.mirrors)
      expect(object.layers.test(mirror.camera.layers)).toBe(false);
  });

  // A point behind the car on its left lands on the left of the displayed
  // image, as on every rear-view display.
  const pose: Pose = { x: 0, y: 0, theta: 0 };
  rear.update(state('R', 0, 0, pose));
  const behindLeft = worldToThree(-4, 1.5, 0);
  const ndc = behindLeft.project(rear.camera);
  expect(ndc.x).toBeGreaterThan(0);
  const { repeat, offset } = rear.target.texture;
  const screenU = ((ndc.x + 1) / 2 - offset.x) / repeat.x;
  expect(screenU).toBeLessThan(0.5);
  const material = rear.screen.material;
  if (Array.isArray(material) || !('map' in material))
    throw new Error('screen has no map');
  expect(material.map).toBe(rear.target.texture);
  mirrors.dispose();
  rear.dispose();
});

test('the top-right overlay keeps clear of the mirrors at common aspect ratios', () => {
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [1024, 768],
    [2560, 1080],
  ] as const) {
    const rect = overlayRect(width, height);
    expect(rect.width).toBeLessThanOrEqual(REAR_CAMERA_TARGET.width);
    expect(rect.height).toBeLessThanOrEqual(REAR_CAMERA_TARGET.height);
    expect(rect.width / rect.height).toBeCloseTo(16 / 9, 9);
    // Right half, upper half of the screen.
    expect(rect.x).toBeGreaterThan(width / 2);
    expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    expect(rect.y).toBeGreaterThanOrEqual(height / 2 - 0.05 * height);
    expect(rect.y + rect.height).toBeLessThanOrEqual(height);

    const driver = createDriverCamera(width / height);
    const mirrors = createMirrors();
    driver.add(mirrors.group);
    driver.updateMatrixWorld(true);
    mirrors.group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const box = new Box3().setFromObject(object);
      const xs: number[] = [];
      const ys: number[] = [];
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) {
            const ndc = new Vector3(x, y, z).project(driver);
            xs.push(((ndc.x + 1) / 2) * width);
            ys.push(((ndc.y + 1) / 2) * height);
          }
      const overlaps =
        Math.min(...xs) < rect.x + rect.width &&
        Math.max(...xs) > rect.x &&
        Math.min(...ys) < rect.y + rect.height &&
        Math.max(...ys) > rect.y;
      expect(
        overlaps,
        `${object.name} at ${String(width)}×${String(height)}`,
      ).toBe(false);
    });
    mirrors.dispose();
  }
});
