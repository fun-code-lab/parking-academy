import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from './config';
import type { Vec2 } from './math/vec2';
import { PREDICT_STEP, predictPath, rearCorners } from './predict';
import { mirrorPose } from './scenario/mirror';
import { Simulation } from './simulation';
import type { Gear, InputFrame, Pose } from './types';

const config = DEFAULT_VEHICLE_CONFIG;
const POSES: readonly Pose[] = [
  { x: 0, y: 0, theta: 0 },
  { x: 3, y: -2, theta: 0.7 },
  { x: -4, y: 5, theta: Math.PI },
  { x: 1.5, y: 2.4, theta: -2.2 },
];
const GEARS: readonly Gear[] = ['D', 'R'];

function expectPoint(actual: Vec2 | undefined, expected: Vec2, digits = 9) {
  if (!actual) throw new Error('missing point');
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
}

function last<T>(items: readonly T[]): T {
  const item = items[items.length - 1];
  if (item === undefined) throw new Error('empty path');
  return item;
}

it('straight wheel gives straight parallel lines', () => {
  for (const pose of POSES)
    for (const gear of GEARS) {
      const path = predictPath(pose, 0, 3, gear, config);
      const heading = { x: Math.cos(pose.theta), y: Math.sin(pose.theta) };
      const sign = gear === 'R' ? -1 : 1;
      const start = rearCorners(pose, config);
      expect(path.distances[0]).toBe(0);
      expect(last(path.distances)).toBe(3);
      expect(path.left).toHaveLength(path.right.length);
      expect(path.left.length).toBeGreaterThanOrEqual(3 / PREDICT_STEP);
      path.distances.forEach((distance, index) => {
        // Each corner moves along the heading by exactly the travelled distance…
        expectPoint(path.left[index], {
          x: start.left.x + sign * distance * heading.x,
          y: start.left.y + sign * distance * heading.y,
        });
        expectPoint(path.right[index], {
          x: start.right.x + sign * distance * heading.x,
          y: start.right.y + sign * distance * heading.y,
        });
        // …so the two lines stay one car width apart and never turn.
        const left = path.left[index];
        const right = path.right[index];
        if (!left || !right) throw new Error('missing sample');
        expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeCloseTo(
          config.width,
          9,
        );
        expect(path.axle[index]?.theta).toBeCloseTo(pose.theta, 12);
      });
      // Reverse paths run behind the bumper, forward ones ahead of it.
      const endLeft = last(path.left);
      const along =
        (endLeft.x - start.left.x) * heading.x +
        (endLeft.y - start.left.y) * heading.y;
      expect(along).toBeCloseTo(sign * 3, 9);
    }
});

it('predicted path equals the simulated path for constant input', () => {
  const start: Pose = { x: 1.5, y: 2.4, theta: 0.3 };
  const delta = config.maxSteer;
  const simulation = new Simulation(
    { vehicle: config, physics: DEFAULT_PHYSICS_CONFIG },
    { pose: start, v: 0, delta, gear: 'R' },
    { centerAllowed: false },
  );
  // Reverse with the wheel held at full left lock.
  const input: InputFrame = {
    up: false,
    down: true,
    left: true,
    right: false,
    brake: false,
    center: false,
  };
  let travelled = 0;
  let ticks = 0;
  while (travelled < 3) {
    const { state } = simulation.step(input);
    ticks++;
    expect(state.gear).toBe('R');
    expect(state.delta).toBe(delta);
    travelled += Math.abs(state.v) * DEFAULT_PHYSICS_CONFIG.tick;
    // At every tick the simulated corners sit on the predicted path.
    const predicted = predictPath(start, delta, travelled, 'R', config);
    const simulated = rearCorners(state.pose, config);
    expectPoint(last(predicted.left), simulated.left);
    expectPoint(last(predicted.right), simulated.right);
    expect(last(predicted.axle).theta).toBeCloseTo(state.pose.theta, 9);
    if (ticks > 10_000) throw new Error('simulation did not travel 3 m');
  }
  // The 3 m prediction is the same arc: its samples lie on the circles the
  // simulated corners follow, with the same turning centre.
  const radius = config.wheelbase / Math.tan(delta);
  const centre = {
    x: start.x - radius * Math.sin(start.theta),
    y: start.y + radius * Math.cos(start.theta),
  };
  const path = predictPath(start, delta, 3, 'R', config);
  const startCorners = rearCorners(start, config);
  const leftRadius = Math.hypot(
    startCorners.left.x - centre.x,
    startCorners.left.y - centre.y,
  );
  const rightRadius = Math.hypot(
    startCorners.right.x - centre.x,
    startCorners.right.y - centre.y,
  );
  for (const point of path.left)
    expect(Math.hypot(point.x - centre.x, point.y - centre.y)).toBeCloseTo(
      leftRadius,
      9,
    );
  for (const point of path.right)
    expect(Math.hypot(point.x - centre.x, point.y - centre.y)).toBeCloseTo(
      rightRadius,
      9,
    );
  // Reversing on left lock swings the heading clockwise by distance / radius.
  expect(last(path.axle).theta).toBeCloseTo(start.theta - 3 / radius, 9);
});

it('mirror invariance', () => {
  const mirror = (point: Vec2): Vec2 => ({ x: point.x, y: -point.y });
  for (const pose of POSES)
    for (const gear of GEARS)
      for (const delta of [0.35, -0.2, config.maxSteer]) {
        const path = predictPath(pose, delta, 3, gear, config);
        const mirrored = predictPath(mirrorPose(pose), -delta, 3, gear, config);
        expect(mirrored.distances).toEqual(path.distances);
        path.left.forEach((point, index) => {
          // Mirroring swaps the sides: the left corner follows the mirrored right path.
          expectPoint(mirrored.right[index], mirror(point), 12);
        });
        path.right.forEach((point, index) => {
          expectPoint(mirrored.left[index], mirror(point), 12);
        });
        path.axle.forEach((sample, index) => {
          const other = mirrored.axle[index];
          if (!other) throw new Error('missing sample');
          expectPoint(other, mirror(sample), 12);
          expect(Math.sin(other.theta)).toBeCloseTo(
            -Math.sin(sample.theta),
            12,
          );
          expect(Math.cos(other.theta)).toBeCloseTo(Math.cos(sample.theta), 12);
        });
      }
});

it('validates the distance and step and handles a zero distance', () => {
  const pose = POSES[1] ?? { x: 0, y: 0, theta: 0 };
  expect(() => predictPath(pose, 0, -1, 'R')).toThrow(RangeError);
  expect(() => predictPath(pose, 0, Number.NaN, 'R')).toThrow(RangeError);
  expect(() => predictPath(pose, 0, 3, 'R', config, 0)).toThrow(RangeError);
  const empty = predictPath(pose, 0.3, 0, 'D');
  for (const point of empty.left)
    expectPoint(point, rearCorners(pose, config).left, 12);
  // A non-multiple distance ends exactly at the requested distance.
  const odd = predictPath(pose, 0.3, 1.05, 'D', config, 0.1);
  expect(last(odd.distances)).toBe(1.05);
  expect(odd.distances).toHaveLength(12);
});
