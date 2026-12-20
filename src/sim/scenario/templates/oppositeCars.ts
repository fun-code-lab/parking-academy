import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import type { Obstacle } from '../types';

/** Bumper-to-bumper spacing of cars parked along a street. */
export const OPPOSITE_CAR_PITCH = 5;

/**
 * A row of cars parked along the far side of a street aisle, centred on x = 0,
 * with their near sides on the line y = `nearY`. The gaps between them and to
 * the ends of the bounds are narrower than a car, so the row closes the aisle.
 */
export function oppositeCars(
  minX: number,
  maxX: number,
  nearY: number,
): Obstacle[] {
  const { length, width } = DEFAULT_VEHICLE_CONFIG;
  const count = Math.round((maxX - minX) / OPPOSITE_CAR_PITCH);
  const centre = (minX + maxX) / 2;
  return Array.from({ length: count }, (_, index) => ({
    id: `opposite-${String(index)}`,
    kind: 'car' as const,
    cx: centre + (index - (count - 1) / 2) * OPPOSITE_CAR_PITCH,
    cy: nearY + width / 2,
    halfL: length / 2,
    halfW: width / 2,
    theta: 0,
  }));
}
