import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Mesh,
  Vector3,
  type MeshStandardMaterial,
  type PlaneGeometry,
} from 'three';
import { expect, test, vi } from 'vitest';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { getScenario, listScenarios } from '../sim/scenario/catalog';
import type { Scenario } from '../sim/scenario/types';
import { carObb } from '../sim/vehicle/kinematics';
import { palette } from '../render2d/palette';
import { DRIVER_EYE } from './driverCamera';
import { ASPHALT_TILE, createAsphaltTexture } from './environment';
import {
  OBSTACLE_HEIGHT,
  PLAYER_HEIGHT,
  SHADOW_HEIGHT,
  buildScene,
} from './scene';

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

test('scene has a sky, textured asphalt and a shadow under every car', () => {
  const scenario = getScenario('par-rev-right');
  const world = buildScene(scenario);
  const sky = world.scene.getObjectByName('sky');
  expect(sky).toBeInstanceOf(Mesh);
  const ground = world.scene.getObjectByName('ground');
  if (!(ground instanceof Mesh)) throw new Error('no ground');
  const material = ground.material as MeshStandardMaterial;
  const asphalt = material.map;
  if (!asphalt) throw new Error('ground has no texture');
  const geometry = ground.geometry as PlaneGeometry;
  expect(asphalt.repeat.x).toBeCloseTo(
    geometry.parameters.width / ASPHALT_TILE,
    9,
  );

  const cars = scenario.obstacles.filter((obstacle) => obstacle.kind === 'car');
  const shadows = world.scene.getObjectByName('shadows');
  expect(shadows?.children).toHaveLength(cars.length);
  for (const car of cars) {
    const shadow = world.scene.getObjectByName(`shadow:${car.id}`);
    expect(shadow?.position.toArray()).toEqual([
      car.cx,
      SHADOW_HEIGHT,
      -car.cy,
    ]);
  }
  world.updatePlayer({ x: 1, y: 2, theta: 0.3 });
  world.scene.updateMatrixWorld(true);
  const own = world.scene.getObjectByName('player-shadow');
  expect(own?.getWorldPosition(new Vector3()).y).toBeCloseTo(SHADOW_HEIGHT, 9);

  const released = vi.fn();
  asphalt.addEventListener('dispose', released);
  world.dispose();
  expect(released).toHaveBeenCalledTimes(1);
});

test('the asphalt grain is the same on every build', () => {
  const first = createAsphaltTexture(10, 10);
  const second = createAsphaltTexture(10, 10);
  expect(first.image.data).toEqual(second.image.data);
  first.dispose();
  second.dispose();
});

test('walls rise above the driver eye and carry a cap', () => {
  expect(OBSTACLE_HEIGHT.wall).toBeGreaterThan(DRIVER_EYE.height);
  const scenario = getScenario('perp-rev-right');
  const world = buildScene(scenario);
  for (const wall of scenario.obstacles.filter((o) => o.kind === 'wall'))
    expect(world.scene.getObjectByName(`cap:${wall.id}`)).toBeInstanceOf(Mesh);
  world.dispose();
});

test('the pavement lies behind the kerb on both sides of the road', () => {
  for (const [id, sign] of [
    ['par-rev-right', -1],
    ['par-rev-left', 1],
  ] as const) {
    const scenario = getScenario(id);
    const kerb = scenario.obstacles.find((o) => o.kind === 'kerb');
    if (!kerb) throw new Error('no kerb');
    const world = buildScene(scenario);
    const slab = world.scene.getObjectByName(`pavement:${kerb.id}`);
    // World y maps to −z; the slab is further from the road than the kerb.
    expect(-(slab?.position.z ?? 0) * sign).toBeGreaterThan(kerb.cy * sign);
    world.dispose();
  }
});

test('asphalt, walls, kerbs and cars have clearly different colours', () => {
  const kinds = ['asphalt', 'wall', 'kerb', 'parkedCar', 'player'] as const;
  const rgb = (hex: string) => new Color(hex);
  for (const a of kinds)
    for (const b of kinds) {
      if (a >= b) continue;
      const x = rgb(palette[a]);
      const y = rgb(palette[b]);
      const distance = Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
      expect(distance, `${a} vs ${b}`).toBeGreaterThan(0.2);
    }
});

/** WCAG contrast ratio; three.js colours are already linear. */
function contrast(a: Color, b: Color): number {
  const luminance = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => x - y,
  );
  return (high + 0.05) / (low + 0.05);
}

test('kerb and pavement colours differ clearly from asphalt', () => {
  // The 2D map uses the palette; the 3D ground is its lighter grain texture.
  const texture = createAsphaltTexture(10, 10);
  const pixels = texture.image.data as Uint8Array;
  const mean = [0, 1, 2].map((channel) => {
    let sum = 0;
    for (let i = channel; i < pixels.length; i += 4) sum += pixels[i] ?? 0;
    return sum / (pixels.length / 4) / 255;
  });
  texture.dispose();
  const [r = 0, g = 0, b = 0] = mean;
  const grounds = [
    new Color(palette.asphalt),
    new Color().setRGB(r, g, b, SRGBColorSpace),
  ];
  for (const scenario of listScenarios()) {
    const world = buildScene(scenario);
    for (const kerb of scenario.obstacles.filter((o) => o.kind === 'kerb'))
      for (const name of [kerb.id, `pavement:${kerb.id}`]) {
        const mesh = world.scene.getObjectByName(name);
        if (!(mesh instanceof Mesh)) throw new Error(`no ${name}`);
        const { color } = mesh.material as MeshStandardMaterial;
        for (const ground of grounds)
          expect(contrast(color, ground), name).toBeGreaterThanOrEqual(1.5);
      }
    world.dispose();
  }
  for (const hex of [palette.kerb, palette.pavement])
    expect(
      contrast(new Color(hex), new Color(palette.asphalt)),
    ).toBeGreaterThanOrEqual(1.5);
});

test('parallel and angled scenarios get a street clear of the parking area', () => {
  for (const scenario of listScenarios()) {
    const world = buildScene(scenario);
    const street = world.scene.getObjectByName('street');
    if (scenario.manoeuvre === 'perpendicular') {
      expect(street).toBeUndefined();
      world.dispose();
      continue;
    }
    // One instanced mesh, so one draw call, for each kind of object.
    expect(street?.children.map((child) => child.name)).toEqual([
      'buildings',
      'trunks',
      'crowns',
      'far-pavement',
      'centre-line',
    ]);
    const buildings = street?.getObjectByName('buildings');
    if (!(buildings instanceof InstancedMesh)) throw new Error('no buildings');
    const matrix = new Matrix4();
    const position = new Vector3();
    const scale = new Vector3();
    for (let i = 0; i < buildings.count; i++) {
      buildings.getMatrixAt(i, matrix);
      matrix.decompose(position, new Quaternion(), scale);
      const nearEdge = -position.z - scale.z / 2;
      const farEdge = -position.z + scale.z / 2;
      expect(
        farEdge < scenario.bounds.minY || nearEdge > scenario.bounds.maxY,
      ).toBe(true);
    }
    world.dispose();
  }
});
