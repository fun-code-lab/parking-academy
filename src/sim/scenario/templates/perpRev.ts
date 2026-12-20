import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import type { Scenario } from '../types';
import { reverseGuidance } from './guidanceSteps';

export interface PerpRevGeometry {
  readonly spotWidth: number;
  readonly spotDepth: number;
  readonly aisleWidth: number;
  /** Free length between each end of the spot row and the side walls. */
  readonly sideMargin?: number;
}

export const DEFAULT_PERP_REV_GEOMETRY: PerpRevGeometry = Object.freeze({
  spotWidth: 2.5,
  spotDepth: 5,
  aisleWidth: 6,
  sideMargin: 3.75,
});

/**
 * Challenge mode (FR-29): same spots, a narrower aisle and shorter row ends.
 * The walls follow the bounds, so the far wall closes the 4.5 m aisle.
 */
export const CHALLENGE_PERP_GEOMETRY: PerpRevGeometry = Object.freeze({
  spotWidth: 2.5,
  spotDepth: 5,
  aisleWidth: 4.5,
  sideMargin: 2.75,
});

/** Five spaces below the aisle; the centre space is the target. */
export function createPerpRevRight(
  geometry: PerpRevGeometry = DEFAULT_PERP_REV_GEOMETRY,
): Scenario {
  const { spotWidth, spotDepth, aisleWidth, sideMargin = 3.75 } = geometry;
  const rowHalfWidth = (5 * spotWidth) / 2;
  const minX = -rowHalfWidth - sideMargin;
  const maxX = rowHalfWidth + sideMargin;
  const minY = -spotDepth;
  const maxY = aisleWidth;
  const wallThickness = 0.2;

  return {
    id: 'perp-rev-right',
    nameKey: 'scenarios.perp-rev-right',
    bounds: { minX, maxX, minY, maxY },
    manoeuvre: 'perpendicular',
    entry: 'reverse',
    side: 'right',
    startPose: { x: 1.5, y: 2.4, theta: 0 },
    startGear: 'D',
    guidance: reverseGuidance('hint.perpRev.approach'),
    referenceScriptId: 'perp-rev-right',
    target: {
      polygon: [
        { x: -spotWidth / 2, y: 0 },
        { x: -spotWidth / 2, y: -spotDepth },
        { x: spotWidth / 2, y: -spotDepth },
        { x: spotWidth / 2, y: 0 },
      ],
      requiredHeading: Math.PI / 2,
    },
    spots: Array.from({ length: 5 }, (_, index) => {
      const left = -rowHalfWidth + index * spotWidth;
      const right = left + spotWidth;
      return {
        id: `spot-${String(index)}`,
        lines: [
          { from: { x: left, y: 0 }, to: { x: left, y: -spotDepth } },
          {
            from: { x: left, y: -spotDepth },
            to: { x: right, y: -spotDepth },
          },
          { from: { x: right, y: -spotDepth }, to: { x: right, y: 0 } },
        ],
      };
    }),
    obstacles: [
      ...[-1, 1].map((side) => ({
        id: side < 0 ? 'neighbour-before' : 'neighbour-after',
        kind: 'car' as const,
        cx: side * spotWidth,
        cy: -spotDepth / 2,
        halfL: DEFAULT_VEHICLE_CONFIG.length / 2,
        halfW: DEFAULT_VEHICLE_CONFIG.width / 2,
        theta: Math.PI / 2,
      })),
      // The row of spots ends at a kerb; walls close the other three sides.
      {
        id: 'outer-kerb',
        kind: 'kerb' as const,
        cx: (minX + maxX) / 2,
        cy: minY - wallThickness / 2,
        halfL: (maxX - minX) / 2 + wallThickness,
        halfW: wallThickness / 2,
        theta: 0,
      },
      {
        id: 'wall-horizontal-1',
        kind: 'wall' as const,
        cx: (minX + maxX) / 2,
        cy: maxY + wallThickness / 2,
        halfL: (maxX - minX) / 2 + wallThickness,
        halfW: wallThickness / 2,
        theta: 0,
      },
      ...[minX - wallThickness / 2, maxX + wallThickness / 2].map(
        (cx, index) => ({
          id: `wall-vertical-${String(index)}`,
          kind: 'wall' as const,
          cx,
          cy: (minY + maxY) / 2,
          halfL: wallThickness / 2,
          halfW: (maxY - minY) / 2,
          theta: 0,
        }),
      ),
    ],
  };
}

export const perpRevRight = createPerpRevRight();
