import { corners, obbIntersects, type Obb } from './obb';

const box: Obb = Object.freeze({
  id: 'a',
  cx: 0,
  cy: 0,
  halfL: 1,
  halfW: 1,
  theta: 0,
});

it('corners of a rotated box', () => {
  const rotated = Object.freeze({
    ...box,
    cx: 3,
    cy: -2,
    halfL: 2,
    theta: Math.PI / 4,
  });
  const actual = corners(rotated);
  const s = Math.SQRT1_2;
  const expected = [
    { x: 3 + s, y: -2 + 3 * s },
    { x: 3 - 3 * s, y: -2 - s },
    { x: 3 - s, y: -2 - 3 * s },
    { x: 3 + 3 * s, y: -2 + s },
  ];
  actual.forEach((point, i) => {
    expect(point.x).toBeCloseTo(expected[i]?.x ?? NaN, 12);
    expect(point.y).toBeCloseTo(expected[i]?.y ?? NaN, 12);
  });
});

it.each([
  ['identical', {}, true],
  ['overlapping', { cx: 1.5 }, true],
  ['contained', { halfL: 0.1, halfW: 0.1 }, true],
  ['separated horizontally', { cx: 2.01 }, false],
  ['separated vertically', { cy: 2.01 }, false],
  ['touching edge', { cx: 2 }, true],
  ['touching corner', { cx: 2, cy: 2 }, true],
  ['rotated overlap', { cx: 2, theta: Math.PI / 4 }, true],
  ['rotated separation', { cx: 2.5, theta: Math.PI / 4 }, false],
  ['rotated contact', { cx: 1 + Math.SQRT2, theta: Math.PI / 4 }, true],
  // World x/y projections overlap, but the diagonal box's local axis separates.
  [
    'separation on rotated axis',
    { cx: 2.2, cy: 2.2, theta: Math.PI / 4 },
    false,
  ],
])(
  'SAT detects overlap, separation and touching-edge: %s',
  (_name, overrides, expected) => {
    const other = Object.freeze({ ...box, id: 'b', ...overrides });
    expect(obbIntersects(box, other)).toBe(expected);
    expect(obbIntersects(other, box)).toBe(expected);
  },
);

it('SAT handles two rotated thin boxes', () => {
  const a = Object.freeze({ ...box, halfL: 3, halfW: 0.1, theta: Math.PI / 4 });
  const b = Object.freeze({ ...a, cx: -0.3, cy: 0.3 });
  expect(obbIntersects(a, b)).toBe(false);
  expect(obbIntersects(a, { ...b, cx: 0, cy: 0, theta: -Math.PI / 4 })).toBe(
    true,
  );
});
