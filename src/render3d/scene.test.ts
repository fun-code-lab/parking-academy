import { BoxGeometry, CylinderGeometry, Mesh } from 'three';
import { expect, test } from 'vitest';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { getScenario, listScenarios } from '../sim/scenario/catalog';
import type { Scenario } from '../sim/scenario/types';
import { carObb } from '../sim/vehicle/kinematics';
import { OBSTACLE_HEIGHT, PLAYER_HEIGHT, buildScene } from './scene';

test('builds one mesh per obstacle with matching size and position', () => {
  for (const scenario of listScenarios()) {
    const world = buildScene(scenario);
    const group = world.scene.getObjectByName('obstacles');
    expect(group?.children).toHaveLength(scenario.obstacles.length);
    expect(world.obstacles.size).toBe(scenario.obstacles.length);
    for (const obstacle of scenario.obstacles) {
      const mesh = world.obstacles.get(obstacle.id);
      expect(mesh).toBeInstanceOf(Mesh);
      if (!mesh) continue;
      expect(mesh.name).toBe(obstacle.id);
      expect(mesh.parent).toBe(group);
      const height = OBSTACLE_HEIGHT[obstacle.kind];
      const geometry = mesh.geometry;
      if (!(geometry instanceof BoxGeometry))
        throw new Error(`${obstacle.id} is not a box`);
      const { width, height: boxHeight, depth } = geometry.parameters;
      expect(width).toBeCloseTo(2 * obstacle.halfL, 12);
      expect(depth).toBeCloseTo(2 * obstacle.halfW, 12);
      expect(boxHeight).toBe(height);
      // World (x, y) maps to Three (x, up, −y); the box rests on the ground.
      expect(mesh.position.x).toBeCloseTo(obstacle.cx, 12);
      expect(mesh.position.y).toBeCloseTo(height / 2, 12);
      expect(mesh.position.z).toBeCloseTo(-obstacle.cy, 12);
      expect(mesh.rotation.y).toBeCloseTo(obstacle.theta, 12);
      // The box's local +x (its length) points along the obstacle heading.
      mesh.updateMatrixWorld(true);
      const axis = mesh.localToWorld(mesh.position.clone().set(1, 0, 0));
      axis.sub(mesh.getWorldPosition(mesh.position.clone()));
      expect(axis.x).toBeCloseTo(Math.cos(obstacle.theta), 9);
      expect(axis.z).toBeCloseTo(-Math.sin(obstacle.theta), 9);
    }
    world.dispose();
  }
});

test('poles become cylinders inscribed in their collision box', () => {
  const base = getScenario('perp-rev-right');
  const scenario: Scenario = {
    ...base,
    obstacles: [
      {
        id: 'pole-1',
        kind: 'pole',
        cx: 3,
        cy: -2,
        halfL: 0.15,
        halfW: 0.1,
        theta: 0.4,
      },
    ],
  };
  const world = buildScene(scenario);
  const pole = world.obstacles.get('pole-1');
  const geometry = pole?.geometry;
  if (!(geometry instanceof CylinderGeometry))
    throw new Error('pole is not a cylinder');
  const parameters = geometry.parameters;
  expect(parameters.radiusTop).toBe(0.1);
  expect(parameters.radiusBottom).toBe(0.1);
  expect(parameters.height).toBe(OBSTACLE_HEIGHT.pole);
  expect(pole?.position.toArray()).toEqual([3, OBSTACLE_HEIGHT.pole / 2, 2]);
});

test('scene has painted lines, target outline, lights and a movable player body', () => {
  const scenario = getScenario('par-rev-left');
  const world = buildScene(scenario);
  const lineCount = scenario.spots.reduce(
    (sum, spot) => sum + spot.lines.length,
    0,
  );
  expect(world.scene.getObjectByName('lines')?.children).toHaveLength(
    lineCount,
  );
  expect(world.scene.getObjectByName('target')?.children).toHaveLength(
    scenario.target.polygon.length,
  );
  expect(world.scene.getObjectByName('ground')).toBeInstanceOf(Mesh);
  const lights = world.scene.children.filter(
    (child) => 'isLight' in child && child.isLight,
  );
  expect(lights.map((light) => light.type).sort()).toEqual([
    'AmbientLight',
    'DirectionalLight',
  ]);
  const pose = { x: 2, y: 1.5, theta: 0.7 };
  world.updatePlayer(pose);
  const body = carObb(pose, DEFAULT_VEHICLE_CONFIG);
  expect(world.player.position.x).toBeCloseTo(body.cx, 12);
  expect(world.player.position.y).toBeCloseTo(PLAYER_HEIGHT / 2, 12);
  expect(world.player.position.z).toBeCloseTo(-body.cy, 12);
  expect(world.player.rotation.y).toBeCloseTo(0.7, 12);
  world.dispose();
});
