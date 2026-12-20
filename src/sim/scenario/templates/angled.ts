import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import { corners } from '../../math/obb';
import type { Scenario } from '../types';
import { forwardGuidance, reverseGuidance } from './guidanceSteps';
import { oppositeCars } from './oppositeCars';

export interface AngledGeometry {
  readonly spotWidth: number;
  readonly spotDepth: number;
  readonly aisleWidth: number;
  /** Free length between the outermost bay corners and the bounds ends. */
  readonly sideMargin?: number;
  /** Close the far side of the aisle with a row of parked cars. */
  readonly carsOpposite?: boolean;
}

export const DEFAULT_ANGLED_GEOMETRY: AngledGeometry = Object.freeze({
  spotWidth: 2.5,
  spotDepth: 5,
  aisleWidth: 6,
  sideMargin: 3,
  carsOpposite: false,
});

/** Challenge mode (FR-29): a 4 m aisle with cars parked on its far side. */
export const CHALLENGE_ANGLED_GEOMETRY: AngledGeometry = Object.freeze({
  spotWidth: 2.5,
  spotDepth: 5,
  aisleWidth: 4,
  sideMargin: 2,
  carsOpposite: true,
});

/** Rectangular 45-degree bays share a horizontal aisle at y >= 0. */
export function createAngledRight(
  entry: Scenario['entry'],
  geometry: AngledGeometry,
): Scenario {
  const {
    spotWidth,
    spotDepth,
    aisleWidth,
    sideMargin = 3,
    carsOpposite = false,
  } = geometry;
  const theta = entry === 'forward' ? -Math.PI / 4 : Math.PI / 4;
  const spacing = spotWidth * Math.SQRT2;
  const cy = -(spotDepth + spotWidth) / (2 * Math.SQRT2);
  const bays = [-2, -1, 0, 1, 2].map((index) => ({
    id: `spot-${String(index)}`,
    cx: index * spacing,
    cy,
    halfL: spotDepth / 2,
    halfW: spotWidth / 2,
    theta,
  }));
  const target = bays[2];
  if (!target) throw new Error('Missing central angled bay');
  const extent =
    2 * spacing + (spotDepth + spotWidth) / (2 * Math.SQRT2) + sideMargin;
  const id = entry === 'forward' ? 'ang-fwd-right' : 'ang-rev-right';
  return {
    id,
    nameKey: `scenarios.${id}`,
    bounds: { minX: -extent, maxX: extent, minY: 2 * cy, maxY: aisleWidth },
    manoeuvre: 'angled',
    entry,
    side: 'right',
    startPose: {
      x: entry === 'forward' ? -8.66 : 1.53,
      y: aisleWidth / 2,
      theta: 0,
    },
    startGear: 'D',
    guidance:
      entry === 'forward'
        ? forwardGuidance('hint.angFwd.approach')
        : reverseGuidance('hint.angRev.approach'),
    referenceScriptId: id,
    target: { polygon: corners(target), requiredHeading: theta },
    spots: bays.map((bay) => {
      const points = corners(bay);
      return {
        id: bay.id,
        lines: points.flatMap((from, index) => {
          const to = points[(index + 1) % points.length];
          // Leave the short edge towards the aisle unpainted.
          if (!to || index === (entry === 'forward' ? 1 : 3)) return [];
          return [{ from, to }];
        }),
      };
    }),
    obstacles: [
      ...[-1, 1].map((side) => ({
        id: side < 0 ? 'neighbour-before' : 'neighbour-after',
        kind: 'car' as const,
        cx: side * spacing,
        cy,
        halfL: DEFAULT_VEHICLE_CONFIG.length / 2,
        halfW: DEFAULT_VEHICLE_CONFIG.width / 2,
        theta,
      })),
      // Along the back ends of the bays, as far as the deepest bay corner.
      {
        id: 'outer-kerb',
        kind: 'kerb',
        cx: 0,
        cy: 2 * cy - 0.1,
        halfL: extent,
        halfW: 0.1,
        theta: 0,
      },
      ...(carsOpposite ? oppositeCars(-extent, extent, aisleWidth) : []),
    ],
  };
}
