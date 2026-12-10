import { corners, obbIntersects, type Obb } from './math/obb';
import type { Obstacle } from './scenario/types';

/** Episode release margin in metres, added to each side of the player box. */
export const CONTACT_MARGIN = 0.01;

/** Squared clearance between disjoint boxes (zero when touching/overlapping). */
function clearanceSquared(a: Obb, b: Obb): number {
  if (obbIntersects(a, b)) return 0;
  const vertexDistances = (from: Obb, to: Obb): number[] => {
    const c = Math.cos(to.theta);
    const s = Math.sin(to.theta);
    return corners(from).map((point) => {
      const dx = point.x - to.cx;
      const dy = point.y - to.cy;
      const x = Math.max(0, Math.abs(dx * c + dy * s) - to.halfL);
      const y = Math.max(0, Math.abs(-dx * s + dy * c) - to.halfW);
      return x * x + y * y;
    });
  };
  return Math.min(...vertexDistances(a, b), ...vertexDistances(b, a));
}

/** A rejected step can leave a gap: approaching across it is still one episode. */
export function hasSeparated(
  previous: Obb,
  current: Obb,
  obstacle: Obb,
): boolean {
  const grown = {
    ...current,
    halfL: current.halfL + CONTACT_MARGIN,
    halfW: current.halfW + CONTACT_MARGIN,
  };
  return (
    !obbIntersects(grown, obstacle) &&
    clearanceSquared(current, obstacle) > clearanceSquared(previous, obstacle)
  );
}

/** Static obstacle snapshot. Scenario order breaks ties deterministically. */
export class CollisionWorld {
  private readonly entries;

  constructor(obstacles: readonly Obstacle[]) {
    this.entries = obstacles.map((obstacle) => ({
      obstacle: Object.freeze({ ...obstacle }),
      radius: Math.hypot(obstacle.halfL, obstacle.halfW),
    }));
  }

  private intersects(
    obb: Obb,
    radius: number,
    entry: (typeof this.entries)[number],
  ): boolean {
    const dx = obb.cx - entry.obstacle.cx;
    const dy = obb.cy - entry.obstacle.cy;
    // Keep the broad phase conservative with respect to SAT's numerical allowance.
    const reach = radius + entry.radius + 1e-11;
    return (
      dx * dx + dy * dy <= reach * reach && obbIntersects(obb, entry.obstacle)
    );
  }

  firstHit(obb: Obb): Obstacle | undefined {
    const radius = Math.hypot(obb.halfL, obb.halfW);
    return this.entries.find((entry) => this.intersects(obb, radius, entry))
      ?.obstacle;
  }

  /** All hits are needed to maintain independent episodes at obstacle junctions. */
  hits(obb: Obb): readonly Obstacle[] {
    const radius = Math.hypot(obb.halfL, obb.halfW);
    return this.entries
      .filter((entry) => this.intersects(obb, radius, entry))
      .map((entry) => entry.obstacle);
  }
}
