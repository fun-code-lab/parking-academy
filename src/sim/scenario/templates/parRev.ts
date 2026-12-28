import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import type { Scenario } from '../types';
import { parallelGuidance } from './guidanceSteps';
import { oppositeCars } from './oppositeCars';

export interface ParallelGeometry {
  readonly spotLength: number;
  readonly spotWidth: number;
  readonly aisleWidth: number;
  /**
   * Extra depth of the parking strip on the kerb side. The parked cars and the
   * start pose stay where `spotWidth` puts them; only the kerb moves back.
   */
  readonly kerbSetback?: number;
  /** Free length between each end car and the end of the bounds. */
  readonly sideMargin?: number;
  /** Close the far side of the lane with a row of parked cars. */
  readonly carsOpposite?: boolean;
}

/** Leaves the parked cars 0.4 m from the kerb. */
const KERB_SETBACK = 0.2;

export const DEFAULT_PARALLEL_GEOMETRY: ParallelGeometry = Object.freeze({
  spotLength: 6,
  spotWidth: 2.2,
  aisleWidth: 6,
  sideMargin: 4,
  carsOpposite: false,
});

/** Challenge mode (FR-29): a 3.8 m lane with cars parked on its far side. */
export const CHALLENGE_PARALLEL_GEOMETRY: ParallelGeometry = Object.freeze({
  spotLength: 6,
  spotWidth: 2.2,
  aisleWidth: 3.8,
  sideMargin: 3,
  carsOpposite: true,
});

export function createParRevRight(
  geometry: ParallelGeometry = DEFAULT_PARALLEL_GEOMETRY,
): Scenario {
  const {
    spotLength,
    spotWidth,
    aisleWidth,
    sideMargin = 4,
    carsOpposite = false,
    kerbSetback = KERB_SETBACK,
  } = geometry;
  const depth = spotWidth + kerbSetback;
  const { length, width, rearOverhang } = DEFAULT_VEHICLE_CONFIG;
  const halfGap = spotLength / 2;
  const minX = -halfGap - length - sideMargin;
  const maxX = -minX;
  const kerbEdge = {
    from: { x: -halfGap, y: -depth },
    to: { x: halfGap, y: -depth },
  };
  return {
    id: 'par-rev-right',
    nameKey: 'scenarios.par-rev-right',
    bounds: { minX, maxX, minY: -depth, maxY: aisleWidth },
    manoeuvre: 'parallel',
    entry: 'reverse',
    side: 'right',
    startPose: {
      x: halfGap + rearOverhang,
      y: -spotWidth / 2 + width + 0.3,
      theta: 0,
    },
    startGear: 'D',
    guidance: parallelGuidance(),
    referenceScriptId: 'par-rev-right',
    target: {
      polygon: [
        { x: -halfGap, y: 0 },
        kerbEdge.from,
        kerbEdge.to,
        { x: halfGap, y: 0 },
      ],
      requiredHeading: 0,
      kerbEdge,
    },
    spots: [-1, 0, 1].map((index) => {
      const centre = index * (halfGap + length / 2);
      const halfLength = index === 0 ? halfGap : length / 2;
      return {
        id: `spot-${String(index)}`,
        lines: [
          {
            from: { x: centre - halfLength, y: 0 },
            to: { x: centre - halfLength, y: -depth },
          },
          {
            from: { x: centre - halfLength, y: -depth },
            to: { x: centre + halfLength, y: -depth },
          },
          {
            from: { x: centre + halfLength, y: -depth },
            to: { x: centre + halfLength, y: 0 },
          },
        ],
      };
    }),
    obstacles: [
      ...[-1, 1].map((side) => ({
        id: side < 0 ? 'neighbour-before' : 'neighbour-after',
        kind: 'car' as const,
        cx: side * (halfGap + length / 2),
        cy: -spotWidth / 2,
        halfL: length / 2,
        halfW: width / 2,
        theta: 0,
      })),
      {
        id: 'outer-kerb',
        kind: 'kerb',
        cx: 0,
        cy: -depth - 0.1,
        halfL: maxX,
        halfW: 0.1,
        theta: 0,
      },
      ...(carsOpposite ? oppositeCars(minX, maxX, aisleWidth) : []),
    ],
  };
}
