import { add, dot, length, rotate, scale, sub } from './vec2';

it('adds, subtracts, scales and measures vectors without changing inputs', () => {
  const a = Object.freeze({ x: 3, y: 4 });
  const b = Object.freeze({ x: -2, y: 1 });
  expect(add(a, b)).toEqual({ x: 1, y: 5 });
  expect(sub(a, b)).toEqual({ x: 5, y: 3 });
  expect(scale(a, -2)).toEqual({ x: -6, y: -8 });
  expect(dot(a, b)).toBe(-2);
  expect(length(a)).toBe(5);
  expect(length({ x: 0, y: 0 })).toBe(0);
  expect(a).toEqual({ x: 3, y: 4 });
  expect(b).toEqual({ x: -2, y: 1 });
});

it('rotates counter-clockwise and preserves length', () => {
  const a = Object.freeze({ x: 3, y: 4 });
  const result = rotate(a, Math.PI / 2);
  expect(result.x).toBeCloseTo(-4);
  expect(result.y).toBeCloseTo(3);
  expect(length(result)).toBeCloseTo(5);
  const restored = rotate(result, -Math.PI / 2);
  expect(restored.x).toBeCloseTo(a.x);
  expect(restored.y).toBeCloseTo(a.y);
});
