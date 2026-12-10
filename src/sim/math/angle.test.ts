import {
  angleDiff,
  degreesToRadians,
  normalizeAngle,
  radiansToDegrees,
} from './angle';

it.each([
  [0, 0],
  [Math.PI, Math.PI],
  [-Math.PI, Math.PI],
  [3 * Math.PI, Math.PI],
  [(-7 * Math.PI) / 2, Math.PI / 2],
  [2 * Math.PI, 0],
  [Math.PI + 0.1, -Math.PI + 0.1],
])('normalizeAngle wraps to (-PI, PI]: %s', (angle, expected) => {
  expect(normalizeAngle(angle)).toBeCloseTo(expected, 12);
});

it('angleDiff takes the signed shortest rotation across the wrap', () => {
  expect(angleDiff(degreesToRadians(170), degreesToRadians(-170))).toBeCloseTo(
    degreesToRadians(20),
  );
  expect(angleDiff(degreesToRadians(-170), degreesToRadians(170))).toBeCloseTo(
    degreesToRadians(-20),
  );
  expect(angleDiff(0, -Math.PI)).toBe(Math.PI);
  expect(angleDiff(1, 1)).toBe(0);
});

it('converts degrees and radians in both directions', () => {
  expect(degreesToRadians(180)).toBe(Math.PI);
  expect(radiansToDegrees(-Math.PI / 2)).toBe(-90);
  expect(radiansToDegrees(degreesToRadians(35))).toBeCloseTo(35);
});
