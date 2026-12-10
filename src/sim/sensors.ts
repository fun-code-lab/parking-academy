import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from './config';
import { corners } from './math/obb';
import { dot, rotate, sub, type Vec2 } from './math/vec2';
import type { Obstacle } from './scenario/types';
import type { Pose } from './types';

/** Zones from the car's left to its right, as the driver sees them. */
export const SENSOR_ZONES = [
  'outerLeft',
  'innerLeft',
  'innerRight',
  'outerRight',
] as const;
export type SensorZone = (typeof SENSOR_ZONES)[number];
export type SensorEnd = 'front' | 'rear';
/** 0 = nothing in range, 1 = far, 2 = near, 3 = very close. */
export type SensorLevel = 0 | 1 | 2 | 3;

export interface SensorReading {
  readonly end: SensorEnd;
  readonly zone: SensorZone;
  /** Metres from the car body to the nearest obstacle in the zone; null if none. */
  readonly distance: number | null;
  readonly level: SensorLevel;
}

export interface SensorConfig {
  /** How far ahead of (or behind) the bumper each zone reaches. */
  readonly range: number;
  /** How far the outer zones reach sideways beyond the body. */
  readonly sideReach: number;
  /** How far the outer zones start back along the side from the bumper. */
  readonly sideBack: number;
  /** Upper distance limits of levels 3, 2 and 1. */
  readonly thresholds: readonly [number, number, number];
}

export const DEFAULT_SENSOR_CONFIG: SensorConfig = Object.freeze({
  range: 1.5,
  sideReach: 0.5,
  sideBack: 0.3,
  thresholds: Object.freeze<[number, number, number]>([0.3, 0.7, 1.5]),
});

type Polygon = readonly Vec2[];

/** Sutherland–Hodgman clip of a polygon by an axis-aligned rectangle. */
function clip(
  polygon: Polygon,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): Vec2[] {
  const edges: [(p: Vec2) => number, (a: Vec2, b: Vec2) => Vec2][] = [
    [(p) => p.x - minX, (a, b) => lerpX(a, b, minX)],
    [(p) => maxX - p.x, (a, b) => lerpX(a, b, maxX)],
    [(p) => p.y - minY, (a, b) => lerpY(a, b, minY)],
    [(p) => maxY - p.y, (a, b) => lerpY(a, b, maxY)],
  ];
  let output = [...polygon];
  for (const [inside, cross] of edges) {
    const input = output;
    output = [];
    input.forEach((current, index) => {
      const previous = input[(index + input.length - 1) % input.length];
      if (!previous) return;
      const currentIn = inside(current) >= 0;
      const previousIn = inside(previous) >= 0;
      if (currentIn !== previousIn) output.push(cross(previous, current));
      if (currentIn) output.push(current);
    });
    if (output.length === 0) break;
  }
  return output;
}

function lerpX(a: Vec2, b: Vec2, x: number): Vec2 {
  const t = (x - a.x) / (b.x - a.x);
  return { x, y: a.y + t * (b.y - a.y) };
}

function lerpY(a: Vec2, b: Vec2, y: number): Vec2 {
  const t = (y - a.y) / (b.y - a.y);
  return { x: a.x + t * (b.x - a.x), y };
}

/** Distance from a point to an axis-aligned box; zero inside it. */
function pointToBox(
  point: Vec2,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): number {
  const dx = Math.max(minX - point.x, 0, point.x - maxX);
  const dy = Math.max(minY - point.y, 0, point.y - maxY);
  return Math.hypot(dx, dy);
}

function pointToSegment(point: Vec2, a: Vec2, b: Vec2): number {
  const edge = sub(b, a);
  const squared = dot(edge, edge);
  const t =
    squared === 0
      ? 0
      : Math.max(0, Math.min(1, dot(sub(point, a), edge) / squared));
  return Math.hypot(point.x - (a.x + t * edge.x), point.y - (a.y + t * edge.y));
}

function separated(a: Polygon, b: Polygon): boolean {
  for (const polygon of [a, b]) {
    for (const [index, start] of polygon.entries()) {
      const end = polygon[(index + 1) % polygon.length];
      if (!end) continue;
      const axis = { x: start.y - end.y, y: end.x - start.x };
      const project = (points: Polygon) => points.map((p) => dot(p, axis));
      const pa = project(a);
      const pb = project(b);
      if (
        Math.max(...pa) < Math.min(...pb) ||
        Math.max(...pb) < Math.min(...pa)
      )
        return true;
    }
  }
  return false;
}

/** Distance between a convex polygon and the car body box; zero on contact. */
function distanceToBody(polygon: Polygon, body: Polygon): number {
  if (!separated(polygon, body)) return 0;
  let best = Infinity;
  for (const [from, to] of [
    [polygon, body],
    [body, polygon],
  ] as const) {
    for (const point of from) {
      for (const [index, start] of to.entries()) {
        const end = to[(index + 1) % to.length];
        if (end) best = Math.min(best, pointToSegment(point, start, end));
      }
    }
  }
  return best;
}

function levelFor(
  distance: number | null,
  thresholds: SensorConfig['thresholds'],
): SensorLevel {
  if (distance === null) return 0;
  // Ignore floating-point roundoff on a threshold.
  const d = distance - 1e-9;
  if (d <= thresholds[0]) return 3;
  if (d <= thresholds[1]) return 2;
  if (d <= thresholds[2]) return 1;
  return 0;
}

/**
 * Pure parking-sensor reading. Works in the car frame (origin at the rear
 * axle, +x towards the nose, +y to the left), like the renderer's car.
 * Inner zones look straight out of the bumper; outer zones also cover the
 * corner and a little of the side, where the car swings when turning.
 */
export function readParkingSensors(
  obstacles: readonly Obstacle[],
  pose: Readonly<Pose>,
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
  config: SensorConfig = DEFAULT_SENSOR_CONFIG,
): SensorReading[] {
  const back = -vehicle.rearOverhang;
  const nose = vehicle.length - vehicle.rearOverhang;
  const half = vehicle.width / 2;
  const body: Polygon = [
    { x: nose, y: half },
    { x: back, y: half },
    { x: back, y: -half },
    { x: nose, y: -half },
  ];
  const local = obstacles.map((obstacle) =>
    corners(obstacle).map((point) =>
      rotate(sub(point, { x: pose.x, y: pose.y }), -pose.theta),
    ),
  );
  const readings: SensorReading[] = [];
  for (const end of ['front', 'rear'] as const) {
    // Lengthwise extent of the zones, measured outwards from the bumper.
    const bumper = end === 'front' ? nose : back;
    const out = end === 'front' ? 1 : -1;
    const span = (from: number, to: number): [number, number] => {
      const a = bumper + out * from;
      const b = bumper + out * to;
      return [Math.min(a, b), Math.max(a, b)];
    };
    const lateral: Record<SensorZone, [number, number]> = {
      outerLeft: [half / 2, half + config.sideReach],
      innerLeft: [0, half / 2],
      innerRight: [-half / 2, 0],
      outerRight: [-half - config.sideReach, -half / 2],
    };
    for (const zone of SENSOR_ZONES) {
      const outer = zone === 'outerLeft' || zone === 'outerRight';
      const [minX, maxX] = span(outer ? -config.sideBack : 0, config.range);
      const [minY, maxY] = lateral[zone];
      let distance: number | null = null;
      for (const polygon of local) {
        const part = clip(polygon, minX, maxX, minY, maxY);
        if (part.length === 0) continue;
        const value =
          part.length < 3
            ? Math.min(
                ...part.map((p) => pointToBox(p, back, nose, -half, half)),
              )
            : distanceToBody(part, body);
        if (distance === null || value < distance) distance = value;
      }
      readings.push({
        end,
        zone,
        distance,
        level: levelFor(distance, config.thresholds),
      });
    }
  }
  return readings;
}

/** Highest level at one end of the car. */
export function maxSensorLevel(
  readings: readonly SensorReading[],
  end: SensorEnd,
): SensorLevel {
  let level: SensorLevel = 0;
  for (const reading of readings)
    if (reading.end === end && reading.level > level) level = reading.level;
  return level;
}
