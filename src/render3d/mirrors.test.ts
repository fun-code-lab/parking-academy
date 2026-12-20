import {
  Box3,
  Scene,
  Vector3,
  type Camera,
  type Object3D,
  type WebGLRenderTarget,
} from 'three';
import { expect, test, vi } from 'vitest';
import { getScenario } from '../sim/scenario/catalog';
import type { Scenario } from '../sim/scenario/types';
import type { Pose } from '../sim/types';
import { createDriverCamera } from './driverCamera';
import {
  COCKPIT_LAYER,
  INTERIOR_MIRROR_MAX_SIZE,
  MIRROR_NAMES,
  SIDE_MIRROR_DEFAULT_PITCH,
  SIDE_MIRROR_MAX_SIZE,
  createMirrors,
  hideFromMirrors,
  type Mirror,
  type MirrorName,
  type MirrorRenderer,
} from './mirrors';
import { buildScene } from './scene';

const POSES: readonly Pose[] = [
  { x: 0, y: 0, theta: 0 },
  { x: 4, y: -2, theta: 0.8 },
  { x: -3, y: 5, theta: Math.PI },
  { x: 1, y: 1, theta: -2.1 },
];

function mirrorOf(mirrors: readonly Mirror[], name: MirrorName): Mirror {
  const found = mirrors.find((mirror) => mirror.name === name);
  if (!found) throw new Error(`missing mirror ${name}`);
  return found;
}

/** Heading and left vectors of the car in Three's ground plane (x, z = −y). */
function carAxes(pose: Pose) {
  return {
    forward: new Vector3(Math.cos(pose.theta), 0, -Math.sin(pose.theta)),
    left: new Vector3(-Math.sin(pose.theta), 0, -Math.cos(pose.theta)),
  };
}

test('three mirror cameras look backwards relative to heading', () => {
  const mirrors = createMirrors();
  expect(mirrors.mirrors.map((mirror) => mirror.name)).toEqual([
    ...MIRROR_NAMES,
  ]);
  for (const pose of POSES) {
    mirrors.update(pose);
    const { forward, left } = carAxes(pose);
    for (const mirror of mirrors.mirrors) {
      const look = mirror.camera.getWorldDirection(new Vector3());
      // Within ≈ 10° of straight back, never sideways or forwards.
      const heading = look.clone().setY(0).normalize();
      expect(heading.dot(forward)).toBeLessThan(-0.98);
      // The interior mirror is level; the side mirrors have the default tilt.
      expect(look.y).toBeCloseTo(
        mirror.name === 'interior' ? 0 : Math.sin(SIDE_MIRROR_DEFAULT_PITCH),
        9,
      );
      const toLeft = look.dot(left);
      if (mirror.name === 'left') expect(toLeft).toBeGreaterThan(0);
      if (mirror.name === 'right') expect(toLeft).toBeLessThan(0);
      if (mirror.name === 'interior') expect(toLeft).toBeCloseTo(0, 9);
    }
    // Positions: side mirrors outside the body on their own side, ahead of the
    // rear axle; the interior mirror is on the centre line.
    const offset = (name: MirrorName) =>
      mirrorOf(mirrors.mirrors, name)
        .camera.getWorldPosition(new Vector3())
        .sub(new Vector3(pose.x, 0, -pose.y));
    expect(offset('interior').dot(left)).toBeCloseTo(0, 9);
    expect(offset('left').dot(left)).toBeGreaterThan(0.9);
    expect(offset('right').dot(left)).toBeLessThan(-0.9);
    for (const name of MIRROR_NAMES) {
      expect(offset(name).dot(forward)).toBeGreaterThan(0.5);
      expect(offset(name).y).toBeGreaterThan(0.5);
    }
  }
  mirrors.dispose();
});

test('mirror textures are horizontally flipped', () => {
  const mirrors = createMirrors();
  for (const mirror of mirrors.mirrors) {
    const texture = mirror.target.texture;
    expect(texture.repeat.x).toBe(-1);
    expect(texture.repeat.y).toBe(1);
    texture.updateMatrix();
    // The left edge of the pane samples the right edge of the render, and back.
    const left = new Vector3(0, 0.5, 1).applyMatrix3(texture.matrix);
    const right = new Vector3(1, 0.5, 1).applyMatrix3(texture.matrix);
    expect(left.x).toBeCloseTo(1, 12);
    expect(right.x).toBeCloseTo(0, 12);
    expect(left.y).toBeCloseTo(0.5, 12);
    // The pane shows that texture.
    const material = mirror.pane.material;
    if (Array.isArray(material) || !('map' in material))
      throw new Error('pane material has no map');
    expect(material.map).toBe(texture);
  }
  mirrors.dispose();
});

test('render targets respect the size limits', () => {
  const mirrors = createMirrors();
  for (const mirror of mirrors.mirrors) {
    const limit =
      mirror.name === 'interior'
        ? INTERIOR_MIRROR_MAX_SIZE
        : SIDE_MIRROR_MAX_SIZE;
    expect(mirror.target.width).toBeGreaterThan(0);
    expect(mirror.target.width).toBeLessThanOrEqual(limit.width);
    expect(mirror.target.height).toBeLessThanOrEqual(limit.height);
    // The camera matches the target so the image is not stretched.
    expect(mirror.camera.aspect).toBeCloseTo(
      mirror.target.width / mirror.target.height,
      12,
    );
  }
  expect(INTERIOR_MIRROR_MAX_SIZE).toEqual({ width: 512, height: 128 });
  expect(SIDE_MIRROR_MAX_SIZE).toEqual({ width: 256, height: 128 });
  mirrors.dispose();
});

test('a parked car on the right appears in the right mirror, on the right side', () => {
  const base = getScenario('perp-rev-right');
  const pose: Pose = { x: 0, y: 0, theta: 0 };
  const scenario: Scenario = {
    ...base,
    obstacles: [
      {
        id: 'parked',
        kind: 'car',
        cx: -6,
        cy: -2.7,
        halfL: 2.1,
        halfW: 0.9,
        theta: 0,
      },
    ],
  };
  const world = buildScene(scenario);
  const parked = world.obstacles.get('parked');
  if (!parked) throw new Error('parked car missing');
  world.scene.updateMatrixWorld(true);
  const mirrors = createMirrors();
  mirrors.update(pose);

  // The car's centre is in the right and interior mirrors' view, not the left's.
  const centreInView = (name: MirrorName): boolean => {
    const camera = mirrorOf(mirrors.mirrors, name).camera;
    const ndc = parked.position.clone().project(camera);
    return Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z < 1;
  };
  expect(centreInView('right')).toBe(true);
  expect(centreInView('left')).toBe(false);
  expect(centreInView('interior')).toBe(true);

  // Where the car's centre lands across the pane, through the real texture
  // transform: pane u = 0 is its left edge, 1 its right edge.
  const right = mirrorOf(mirrors.mirrors, 'right');
  const ndc = parked.position.clone().project(right.camera);
  expect(Math.abs(ndc.x)).toBeLessThan(1);
  // Looking backwards, the car's right-hand side is on the left of the render…
  expect(ndc.x).toBeLessThan(0);
  const { repeat, offset } = right.target.texture;
  const sampledU = (ndc.x + 1) / 2;
  const paneU = (sampledU - offset.x) / repeat.x;
  // …and the flipped pane puts it on the right, as in a real mirror.
  expect(paneU).toBeGreaterThan(0.5);
  world.dispose();
  mirrors.dispose();
});

test('mirrors render into their own targets, advance the tick and restore the target', () => {
  const mirrors = createMirrors();
  const scene = new Scene();
  const previous = { isPrevious: true } as never;
  const calls: string[] = [];
  const renderer: MirrorRenderer = {
    getRenderTarget: () => previous,
    setRenderTarget: vi.fn((target: WebGLRenderTarget | null) => {
      calls.push(
        target === previous
          ? 'restore'
          : (mirrors.mirrors.find((mirror) => mirror.target === target)?.name ??
              'unknown'),
      );
    }),
    render: vi.fn((_scene: Object3D, camera: Camera) => {
      calls.push(`render:${camera.name}`);
    }),
  };
  expect(mirrors.status.map((entry) => entry.lastRenderTick)).toEqual([
    0, 0, 0,
  ]);
  mirrors.render(renderer, scene);
  mirrors.render(renderer, scene);
  expect(mirrors.status).toEqual([
    { name: 'interior', lastRenderTick: 2 },
    { name: 'left', lastRenderTick: 2 },
    { name: 'right', lastRenderTick: 2 },
  ]);
  expect(calls.slice(0, 7)).toEqual([
    'interior',
    'render:mirror-camera-interior',
    'left',
    'render:mirror-camera-left',
    'right',
    'render:mirror-camera-right',
    'restore',
  ]);
  mirrors.dispose();
});

test('the cockpit and mirror panes are hidden from the mirror cameras', () => {
  const mirrors = createMirrors();
  const driver = createDriverCamera();
  driver.layers.enable(COCKPIT_LAYER);
  const panes: string[] = [];
  mirrors.group.traverse((object) => {
    if (object.name.startsWith('mirror-') && 'isMesh' in object)
      panes.push(object.name);
    if ('isMesh' in object) {
      expect(object.layers.test(driver.layers)).toBe(true);
      for (const mirror of mirrors.mirrors)
        expect(object.layers.test(mirror.camera.layers)).toBe(false);
    }
  });
  expect(panes.length).toBeGreaterThanOrEqual(3);

  const other = new Scene();
  other.add(mirrors.group);
  hideFromMirrors(other);
  for (const mirror of mirrors.mirrors)
    expect(other.layers.test(mirror.camera.layers)).toBe(false);
  mirrors.dispose();
});

test('side panes stay on screen and clear of the minimap and each other', () => {
  for (const [width, height] of [
    [1357, 518],
    [1280, 575],
    [1920, 935],
    [1024, 620],
  ] as const) {
    const driver = createDriverCamera(width / height);
    const mirrors = createMirrors();
    driver.add(mirrors.group);
    mirrors.layout(width / height);
    driver.updateMatrixWorld(true);
    for (const { name, pane } of mirrors.mirrors) {
      const box = new Box3().setFromObject(pane);
      const low = box.min.clone().project(driver);
      const high = box.max.clone().project(driver);
      expect(low.x).toBeGreaterThanOrEqual(-1);
      expect(high.x).toBeLessThanOrEqual(1);
      expect(high.y).toBeLessThanOrEqual(1);
      // The minimap covers the bottom 200 px on the left.
      const bottom = ((1 - low.y) / 2) * height;
      if (name === 'left') expect(bottom).toBeLessThanOrEqual(height - 200);
    }
    mirrors.dispose();
  }
});

test('side mirror cameras are pitched down by the default tilt; interior is level', () => {
  expect((SIDE_MIRROR_DEFAULT_PITCH * 180) / Math.PI).toBeCloseTo(-10, 9);
  const mirrors = createMirrors();
  for (const pose of POSES) {
    mirrors.update(pose);
    for (const { name, camera } of mirrors.mirrors) {
      const look = camera.getWorldDirection(new Vector3());
      expect(Math.asin(look.y)).toBeCloseTo(
        name === 'interior' ? 0 : SIDE_MIRROR_DEFAULT_PITCH,
        9,
      );
      // Tilted only: the horizon stays level.
      const across = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      expect(across.y).toBeCloseTo(0, 9);
    }
  }
  mirrors.dispose();
});

test('side panes are larger than in P7 and stay inside the view at aspect 1.0, 2.4 and 16/9', () => {
  const previousArea = 0.32 * 0.16;
  for (const aspect of [1, 2.4, 16 / 9]) {
    const driver = createDriverCamera(aspect);
    const mirrors = createMirrors();
    driver.add(mirrors.group);
    mirrors.layout(aspect);
    driver.updateMatrixWorld(true);
    for (const name of ['left', 'right'] as const) {
      const { pane } = mirrorOf(mirrors.mirrors, name);
      const size = new Box3().setFromObject(pane).getSize(new Vector3());
      expect(size.x / size.y).toBeCloseTo(2, 9);
      expect((size.x * size.y) / previousArea).toBeGreaterThan(1.25);
      expect((size.x * size.y) / previousArea).toBeLessThan(1.35);
      const frame = mirrors.group.getObjectByName(`mirror-frame-${name}`);
      if (!frame) throw new Error(`missing frame ${name}`);
      const box = new Box3().setFromObject(frame);
      const low = box.min.clone().project(driver);
      const high = box.max.clone().project(driver);
      expect(low.x).toBeGreaterThanOrEqual(-1);
      expect(high.x).toBeLessThanOrEqual(1);
      expect(low.y).toBeGreaterThanOrEqual(-1);
      expect(high.y).toBeLessThanOrEqual(1);
      // Each pane keeps to its own half of the view.
      if (name === 'left') expect(high.x).toBeLessThan(0);
      else expect(low.x).toBeGreaterThan(0);
    }
    mirrors.dispose();
  }
});

test('setTilt changes the pitch of both side cameras and clamps to the range', () => {
  const mirrors = createMirrors();
  const pose: Pose = { x: 2, y: 1, theta: 0.7 };
  mirrors.update(pose);
  const degrees = (name: MirrorName) => {
    const { camera } = mirrorOf(mirrors.mirrors, name);
    const look = camera.getWorldDirection(new Vector3());
    return (Math.asin(look.y) * 180) / Math.PI;
  };
  for (const [requested, applied] of [
    [0, 0],
    [-16, -16],
    [-20, -20],
    [-45, -20],
    [12, 0],
  ] as const) {
    mirrors.setTilt(requested);
    // At once, and still after the cameras are moved again.
    for (const move of [false, true]) {
      if (move) mirrors.update(pose);
      expect(degrees('left')).toBeCloseTo(applied, 9);
      expect(degrees('right')).toBeCloseTo(applied, 9);
      expect(degrees('interior')).toBeCloseTo(0, 9);
    }
  }
  mirrors.dispose();
});
