import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import { angleDiff } from '../math/angle';
import { corners } from '../math/obb';
import type { Pose } from '../types';
import { carObb, frontAxle, integratePose } from './kinematics';

const config = DEFAULT_VEHICLE_CONFIG;
const dt = DEFAULT_PHYSICS_CONFIG.tick;
const L = config.wheelbase;
const delta = config.maxSteer;
const radius = L / Math.tan(delta);

it('straight forward moves along heading', () => {
  for (const theta of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.7]) {
    const start = { x: 3, y: -2, theta };
    const end = integratePose(start, 1.5, 0, 2, L);
    expect(end.x).toBeCloseTo(start.x + 3 * Math.cos(theta), 12);
    expect(end.y).toBeCloseTo(start.y + 3 * Math.sin(theta), 12);
    expect(end.theta).toBe(theta);
  }
});

it('constant left steer forward closes a circle (error < 1 cm)', () => {
  const start = { x: 4, y: -3, theta: 0.7 };
  const ticks = 1200;
  const speed = (2 * Math.PI * radius) / (ticks * dt);
  let pose = start;
  for (let tick = 0; tick < ticks; tick++) {
    pose = integratePose(pose, speed, delta, dt, L);
  }
  expect(Math.hypot(pose.x - start.x, pose.y - start.y)).toBeLessThan(0.01);
  expect(Math.abs(angleDiff(start.theta, pose.theta))).toBeLessThan(1e-10);
});

it('turning radius equals L / tan delta', () => {
  for (const steer of [delta, -delta, 0.1]) {
    const signedRadius = L / Math.tan(steer);
    const start = { x: 2, y: -3, theta: 0.4 };
    const centre = {
      x: start.x - signedRadius * Math.sin(start.theta),
      y: start.y + signedRadius * Math.cos(start.theta),
    };
    let pose = start;
    for (let tick = 0; tick < 600; tick++) {
      pose = integratePose(pose, 1, steer, dt, L);
      expect(Math.hypot(pose.x - centre.x, pose.y - centre.y)).toBeCloseTo(
        Math.abs(signedRadius),
        10,
      );
    }
    expect(Math.hypot(pose.x - start.x, pose.y - start.y)).toBeGreaterThan(1);
  }
});

it('forward left increases heading', () => {
  const end = integratePose({ x: 0, y: 0, theta: 0 }, 1, delta, 1, L);
  expect(end.theta).toBeCloseTo(1 / radius, 12);
  expect(end.x).toBeGreaterThan(0);
  expect(end.y).toBeGreaterThan(0);
});

it("reverse left decreases heading and moves rear axle to the car's left", () => {
  for (const theta of [0, 0.8, -2]) {
    const start = { x: 3, y: -1, theta };
    const end = integratePose(start, -1, delta, 1, L);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    expect(angleDiff(theta, end.theta)).toBeCloseTo(-1 / radius, 12);
    expect(dx * Math.cos(theta) + dy * Math.sin(theta)).toBeLessThan(0);
    expect(-dx * Math.sin(theta) + dy * Math.cos(theta)).toBeGreaterThan(0);
  }
});

it('reverse retraces the forward arc', () => {
  for (const steer of [delta, -delta]) {
    const start = { x: 4, y: -2, theta: 3 };
    const path: Pose[] = [start];
    let pose = start;
    for (let tick = 0; tick < 600; tick++) {
      pose = integratePose(pose, 1.2, steer, dt, L);
      path.push(pose);
    }
    for (const expected of path.slice(0, -1).reverse()) {
      pose = integratePose(pose, -1.2, steer, dt, L);
      expect(pose.x).toBeCloseTo(expected.x, 10);
      expect(pose.y).toBeCloseTo(expected.y, 10);
      expect(angleDiff(expected.theta, pose.theta)).toBeCloseTo(0, 10);
    }
  }
});

it('front axle radius is sqrt(R squared + L squared)', () => {
  for (const speed of [-1, 1]) {
    let pose = { x: 0, y: 0, theta: 0 };
    for (let tick = 0; tick < 600; tick++) {
      pose = integratePose(pose, speed, delta, dt, L);
      const front = frontAxle(pose, L);
      expect(Math.hypot(front.x, front.y - radius)).toBeCloseTo(
        Math.hypot(radius, L),
        10,
      );
    }
  }
});

it('no lateral slip: velocity of rear axle is always along heading', () => {
  // Central finite differences estimate instantaneous velocity, avoiding the
  // normal chord offset of a finite one-sided displacement on a circle.
  const h = 1e-4;
  for (const speed of [-1.2, 1.5]) {
    for (const steer of [-delta, 0, delta]) {
      let pose = { x: 1, y: -2, theta: 2.8 };
      for (let tick = 0; tick < 300; tick++) {
        const before = integratePose(pose, -speed, steer, h, L);
        const after = integratePose(pose, speed, steer, h, L);
        const vx = (after.x - before.x) / (2 * h);
        const vy = (after.y - before.y) / (2 * h);
        expect(
          Math.abs(-vx * Math.sin(pose.theta) + vy * Math.cos(pose.theta)),
        ).toBeLessThan(1e-8);
        expect(
          vx * Math.cos(pose.theta) + vy * Math.sin(pose.theta),
        ).toBeCloseTo(speed, 8);
        pose = integratePose(pose, speed, steer, dt, L);
      }
    }
  }
});

it('carObb centre and size for default config', () => {
  expect(carObb({ x: 2, y: 3, theta: 0 }, config)).toEqual({
    id: 'player',
    cx: 3.35,
    cy: 3,
    halfL: 2.1,
    halfW: 0.9,
    theta: 0,
  });
  const box = carObb({ x: 2, y: 3, theta: Math.PI / 2 }, config);
  expect(box.cx).toBeCloseTo(2, 12);
  expect(box.cy).toBeCloseTo(4.35, 12);
  expect(box.theta).toBe(Math.PI / 2);
});

it('carObb respects custom dimensions and bumper offsets', () => {
  const custom = {
    ...config,
    length: 5,
    width: 2,
    wheelbase: 3,
    rearOverhang: 1.2,
  };
  const pose = { x: -3, y: 4, theta: 0.6 };
  const box = carObb(pose, custom);
  const local = corners(box).map((corner) => ({
    x:
      (corner.x - pose.x) * Math.cos(pose.theta) +
      (corner.y - pose.y) * Math.sin(pose.theta),
    y:
      -(corner.x - pose.x) * Math.sin(pose.theta) +
      (corner.y - pose.y) * Math.cos(pose.theta),
  }));
  expect(Math.min(...local.map((point) => point.x))).toBeCloseTo(-1.2, 12);
  expect(Math.max(...local.map((point) => point.x))).toBeCloseTo(3.8, 12);
  expect(Math.min(...local.map((point) => point.y))).toBeCloseTo(-1, 12);
  expect(Math.max(...local.map((point) => point.y))).toBeCloseTo(1, 12);
});

it('frontAxle uses the supplied wheelbase and heading', () => {
  const front = frontAxle({ x: 2, y: -3, theta: Math.PI / 2 }, 3.2);
  expect(front.x).toBeCloseTo(2, 12);
  expect(front.y).toBeCloseTo(0.2, 12);
});

it('straight reverse moves opposite heading', () => {
  const end = integratePose({ x: 1, y: 2, theta: Math.PI / 2 }, -1, 0, 2, L);
  expect(end.x).toBeCloseTo(1, 12);
  expect(end.y).toBeCloseTo(0, 12);
  expect(end.theta).toBe(Math.PI / 2);
});

it('zero speed or zero time preserves position without mutating the pose', () => {
  const pose = Object.freeze({ x: 2, y: 3, theta: 0.7 });
  for (const steer of [0, delta]) {
    expect(integratePose(pose, 0, steer, dt, L)).toEqual(pose);
    expect(integratePose(pose, 1, steer, 0, L)).toEqual(pose);
  }
  integratePose(pose, 1, delta, dt, L);
  frontAxle(pose, L);
  carObb(pose, config);
  expect(pose).toEqual({ x: 2, y: 3, theta: 0.7 });
});

it('normalizes heading across both wrap boundaries and multiple revolutions', () => {
  for (const sign of [-1, 1]) {
    const start = { x: 0, y: 0, theta: sign * (Math.PI - 0.01) };
    const end = integratePose(start, sign, delta, 0.1 * radius, L);
    expect(end.theta).toBeCloseTo(sign * (-Math.PI + 0.09), 12);
    expect(
      integratePose({ ...start, theta: sign * 8 * Math.PI }, 0, 0, dt, L).theta,
    ).toBe(0);
    const turns = integratePose(
      { x: 0, y: 0, theta: 0 },
      sign,
      delta,
      (4 * Math.PI + Math.PI / 2) * radius,
      L,
    );
    expect(turns.theta).toBeCloseTo((sign * Math.PI) / 2, 12);
    expect(turns.x).toBeCloseTo(sign * radius, 12);
    expect(turns.y).toBeCloseTo(radius, 12);
  }
});

it('uses the FR-1 straight threshold and remains accurate just above it', () => {
  for (const sign of [-1, 1]) {
    const pose = { x: 0, y: 0, theta: 0 };
    expect(integratePose(pose, 1, Math.atan(sign * 1e-9), 1, L)).toEqual({
      x: 1,
      y: 0,
      theta: 0,
    });
    const end = integratePose(pose, 1, Math.atan(sign * 2e-9), 1, L);
    expect(end.x).toBeCloseTo(1, 14);
    expect(end.y).toBeCloseTo((sign * 1e-9) / L, 18);
    expect(end.theta).toBeCloseTo((sign * 2e-9) / L, 18);
  }
});
