import { add, dot, rotate, sub, type Vec2 } from './vec2';

export interface Obb {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
  readonly halfL: number;
  readonly halfW: number;
  readonly theta: number;
}

/** Counter-clockwise corners, starting at local (+halfL, +halfW). */
export function corners(obb: Obb): readonly [Vec2, Vec2, Vec2, Vec2] {
  const centre = { x: obb.cx, y: obb.cy };
  const corner = (x: number, y: number): Vec2 =>
    add(centre, rotate({ x, y }, obb.theta));
  return [
    corner(obb.halfL, obb.halfW),
    corner(-obb.halfL, obb.halfW),
    corner(-obb.halfL, -obb.halfW),
    corner(obb.halfL, -obb.halfW),
  ];
}

/** SAT on both local axes of both boxes. Edge/corner contact intersects. */
export function obbIntersects(a: Obb, b: Obb): boolean {
  const ax = rotate({ x: 1, y: 0 }, a.theta);
  const ay = rotate({ x: 0, y: 1 }, a.theta);
  const bx = rotate({ x: 1, y: 0 }, b.theta);
  const by = rotate({ x: 0, y: 1 }, b.theta);
  const separation = sub({ x: b.cx, y: b.cy }, { x: a.cx, y: a.cy });
  return [ax, ay, bx, by].every((axis) => {
    const radiusA =
      a.halfL * Math.abs(dot(ax, axis)) + a.halfW * Math.abs(dot(ay, axis));
    const radiusB =
      b.halfL * Math.abs(dot(bx, axis)) + b.halfW * Math.abs(dot(by, axis));
    return Math.abs(dot(separation, axis)) <= radiusA + radiusB + 1e-12;
  });
}
