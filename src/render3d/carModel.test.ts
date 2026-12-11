import {
  Box3,
  Color,
  Mesh,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import { expect, test } from 'vitest';
import { listScenarios } from '../sim/scenario/catalog';
import { CAR_COLORS, createCarGeometry } from './carModel';
import { createDriverCamera } from './driverCamera';
import { COCKPIT_LAYER, createMirrors } from './mirrors';
import { createRearCamera } from './rearCamera';
import { buildScene, OBSTACLE_HEIGHT } from './scene';

function bounds(geometry: BufferGeometry): Box3 {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) throw new Error('no bounding box');
  return box;
}

test('the car model fills its footprint exactly, from the ground up', () => {
  const box = bounds(createCarGeometry(4.2, 1.8, 1.45, '#ffffff'));
  expect(box.min.x).toBeCloseTo(-2.1, 5);
  expect(box.max.x).toBeCloseTo(2.1, 5);
  expect(box.min.y).toBeCloseTo(0, 5);
  expect(box.max.y).toBeCloseTo(1.45, 5);
  expect(box.min.z).toBeCloseTo(-0.9, 5);
  expect(box.max.z).toBeCloseTo(0.9, 5);
});

test('white lamps mark the front and red lamps the back', () => {
  const geometry = createCarGeometry(4.2, 1.8, 1.45, '#3f9a72');
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const at = (end: number) => {
    const found = new Set<string>();
    for (let i = 0; i < position.count; i++)
      if (Math.abs(position.getX(i) - end) < 1e-4)
        found.add(
          new Color(color.getX(i), color.getY(i), color.getZ(i)).getHexString(),
        );
    return [...found];
  };
  expect(at(2.1)).toEqual([new Color(CAR_COLORS.headlight).getHexString()]);
  expect(at(-2.1)).toEqual([new Color(CAR_COLORS.taillight).getHexString()]);
});

test('every parked car shows one model matching its collision box', () => {
  for (const scenario of listScenarios()) {
    const world = buildScene(scenario);
    for (const obstacle of scenario.obstacles) {
      if (obstacle.kind !== 'car') continue;
      const hull = world.obstacles.get(obstacle.id);
      if (!hull) throw new Error('no car');
      expect((hull.material as MeshStandardMaterial).visible).toBe(false);
      // A single mesh, so a single draw call.
      expect(hull.children).toHaveLength(1);
      const model = hull.children[0];
      if (!(model instanceof Mesh)) throw new Error('no model');
      expect(hull.position.y + model.position.y).toBeCloseTo(0, 9);
      const box = bounds(model.geometry as BufferGeometry);
      expect(box.max.x - box.min.x).toBeCloseTo(2 * obstacle.halfL, 5);
      expect(box.max.z - box.min.z).toBeCloseTo(2 * obstacle.halfW, 5);
      expect(box.max.y).toBeCloseTo(OBSTACLE_HEIGHT.car, 5);
    }
    world.dispose();
  }
});

test('only the side mirrors see the own car', () => {
  const [scenario] = listScenarios();
  if (!scenario) throw new Error('no scenario');
  const world = buildScene(scenario);
  const body = world.player.getObjectByName('player-body');
  if (!body) throw new Error('no body');
  const mirrors = createMirrors();
  for (const mirror of mirrors.mirrors)
    expect(body.layers.test(mirror.camera.layers)).toBe(
      mirror.name !== 'interior',
    );
  const driver = createDriverCamera();
  driver.layers.enable(COCKPIT_LAYER);
  expect(body.layers.test(driver.layers)).toBe(false);
  expect(body.layers.test(createRearCamera().camera.layers)).toBe(false);
  mirrors.dispose();
  world.dispose();
});
