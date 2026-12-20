import type { Obb } from '../sim/math/obb';
import type { Obstacle, Rect } from '../sim/scenario/types';

/** Purely visual: the pavement has no collision, the kerb in front of it does. */
export const PAVEMENT_WIDTH = 2.5;

/** +1 or −1: the side of the kerb that faces away from the parking area. */
export function outerSide(kerb: Obstacle, bounds: Rect): 1 | -1 {
  const x = kerb.cx - (bounds.minX + bounds.maxX) / 2;
  const y = kerb.cy - (bounds.minY + bounds.maxY) / 2;
  return -x * Math.sin(kerb.theta) + y * Math.cos(kerb.theta) >= 0 ? 1 : -1;
}

/** The footprint of the pavement behind a kerb, shared by both views. */
export function pavementBehind(kerb: Obstacle, bounds: Rect): Obb {
  const offset = outerSide(kerb, bounds) * (kerb.halfW + PAVEMENT_WIDTH / 2);
  return {
    id: `pavement:${kerb.id}`,
    cx: kerb.cx - Math.sin(kerb.theta) * offset,
    cy: kerb.cy + Math.cos(kerb.theta) * offset,
    halfL: kerb.halfL,
    halfW: PAVEMENT_WIDTH / 2,
    theta: kerb.theta,
  };
}
