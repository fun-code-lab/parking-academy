import { polygonContainsObb, pointInPolygon } from './polygon';
import { rotate } from './vec2';

const polygon = Object.freeze([
  Object.freeze({ x: -2, y: -1 }),
  Object.freeze({ x: 2, y: -1 }),
  Object.freeze({ x: 2, y: 1 }),
  Object.freeze({ x: -2, y: 1 }),
]);
const box = Object.freeze({
  id: 'car',
  cx: 0,
  cy: 0,
  halfL: 2,
  halfW: 1,
  theta: 0,
});

it('pointInPolygon includes edges and vertices with either winding', () => {
  for (const poly of [polygon, [...polygon].reverse()]) {
    expect(pointInPolygon({ x: 0, y: 0 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 2, y: 0 }, poly)).toBe(true);
    expect(pointInPolygon({ x: -2, y: -1 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 2.01, y: 0 }, poly)).toBe(false);
  }
});

it('pointInPolygon handles concave polygons and empty input', () => {
  const concave = [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 3, y: 1 },
    { x: 1, y: 1 },
    { x: 1, y: 3 },
    { x: 0, y: 3 },
  ];
  expect(pointInPolygon({ x: 0.5, y: 2 }, concave)).toBe(true);
  expect(pointInPolygon({ x: 2, y: 2 }, concave)).toBe(false);
  expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
  expect(pointInPolygon({ x: 0, y: 0 }, polygon.slice(0, 2))).toBe(false);
});

it('polygonContainsObb respects tolerance', () => {
  expect(polygonContainsObb(polygon, box, 0)).toBe(true);
  const shifted = Object.freeze({ ...box, cx: 0.05 });
  expect(polygonContainsObb(polygon, shifted, 0)).toBe(false);
  expect(polygonContainsObb(polygon, shifted, 0.05)).toBe(true);
  expect(polygonContainsObb(polygon, { ...box, cx: 0.0501 }, 0.05)).toBe(false);
  expect(
    polygonContainsObb(polygon, { ...box, cx: 0.04, cy: 0.04 }, 0.05),
  ).toBe(false);
  expect(
    polygonContainsObb(polygon, { ...box, cx: 0.03, cy: 0.04 }, 0.05),
  ).toBe(true);
  expect(polygonContainsObb([], box, 0.05)).toBe(false);
  expect(polygonContainsObb(polygon, box, -0.01)).toBe(false);
});

it('containment is invariant under rotation and polygon winding', () => {
  const rotatedPolygon = polygon
    .map((point) => rotate(point, Math.PI / 4))
    .reverse();
  expect(
    polygonContainsObb(rotatedPolygon, { ...box, theta: Math.PI / 4 }, 0),
  ).toBe(true);
  expect(
    polygonContainsObb(rotatedPolygon, { ...box, theta: Math.PI / 2 }, 0),
  ).toBe(false);
});

it('repeated polygon vertices do not change containment', () => {
  expect(
    pointInPolygon({ x: 0, y: 0 }, [...polygon, ...polygon.slice(0, 1)]),
  ).toBe(true);
});
