import { corners, type Obb } from './obb';
import { add, dot, length, scale, sub, type Vec2 } from './vec2';

function distanceToSegment(point: Vec2, a: Vec2, b: Vec2): number {
  const edge = sub(b, a);
  const squaredLength = dot(edge, edge);
  const t =
    squaredLength === 0
      ? 0
      : Math.max(0, Math.min(1, dot(sub(point, a), edge) / squaredLength));
  return length(sub(point, add(a, scale(edge, t))));
}

/** Boundary-inclusive ray casting for a simple polygon of either winding. */
export function pointInPolygon(point: Vec2, polygon: readonly Vec2[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    if (!b) return false;
    if (distanceToSegment(point, a, b) <= 1e-12) return true;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y)
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** FR-10: every car corner lies inside the polygon grown by tolerance metres. */
export function polygonContainsObb(
  polygon: readonly Vec2[],
  obb: Obb,
  tolerance: number,
): boolean {
  if (polygon.length < 3 || tolerance < 0) return false;
  return corners(obb).every(
    (point) =>
      pointInPolygon(point, polygon) ||
      polygon.some((a, i) => {
        const b = polygon[(i + 1) % polygon.length];
        return (
          b !== undefined && distanceToSegment(point, a, b) <= tolerance + 1e-12
        );
      }),
  );
}
