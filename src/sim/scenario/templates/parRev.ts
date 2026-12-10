import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import type { Scenario } from '../types';
import { parallelGuidance } from './guidanceSteps';

export interface ParallelGeometry {
  readonly spotLength: number;
  readonly spotWidth: number;
  readonly aisleWidth: number;
}

export const DEFAULT_PARALLEL_GEOMETRY: ParallelGeometry = Object.freeze({
  spotLength: 6,
  spotWidth: 2.2,
  aisleWidth: 6,
});

export function createParRevRight(
  geometry: ParallelGeometry = DEFAULT_PARALLEL_GEOMETRY,
): Scenario {
  const { spotLength, spotWidth, aisleWidth } = geometry;
  const { length, width, rearOverhang } = DEFAULT_VEHICLE_CONFIG;
  const halfGap = spotLength / 2;
  const minX = -halfGap - length - 4;
  const maxX = -minX;
  const kerbEdge = {
    from: { x: -halfGap, y: -spotWidth },
    to: { x: halfGap, y: -spotWidth },
  };
  return {
    id: 'par-rev-right',
    nameKey: 'scenarios.par-rev-right',
    bounds: { minX, maxX, minY: -spotWidth, maxY: aisleWidth },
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
            to: { x: centre - halfLength, y: -spotWidth },
          },
          {
            from: { x: centre - halfLength, y: -spotWidth },
            to: { x: centre + halfLength, y: -spotWidth },
          },
          {
            from: { x: centre + halfLength, y: -spotWidth },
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
        cy: -spotWidth - 0.1,
        halfL: maxX,
        halfW: 0.1,
        theta: 0,
      },
    ],
  };
}
