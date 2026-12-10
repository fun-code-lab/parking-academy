import {
  DEFAULT_TOLERANCES,
  DEFAULT_VEHICLE_CONFIG,
  type Tolerances,
  type VehicleConfig,
} from './config';
import { angleDiff } from './math/angle';
import { corners, type Obb } from './math/obb';
import { polygonContainsObb } from './math/polygon';
import { dot, length, sub } from './math/vec2';
import type { Scenario } from './scenario/types';
import { TICK_DT } from './simulation';
import type { VehicleState } from './types';
import { carObb } from './vehicle/kinematics';

export interface ParkingCheck {
  readonly insideSpot: boolean;
  readonly invadesNeighbour: boolean;
  readonly headingOk: boolean;
  readonly kerbOk: boolean;
  readonly stopped: boolean;
  /** Instantaneous conditions; the stationary duration belongs to the tracker. */
  readonly allOk: boolean;
}

export interface ParkingConfig {
  readonly vehicle?: VehicleConfig;
  readonly tolerances?: Tolerances;
}

const EPSILON = 1e-12;

/** Neighbour boundaries run along the car, or across it for parallel bays. */
function invadesNeighbour(
  scenario: Scenario,
  box: Obb,
  tolerance: number,
): boolean {
  const polygon = scenario.target.polygon;
  const centre = polygon.reduce(
    (sum, point) => ({
      x: sum.x + point.x / polygon.length,
      y: sum.y + point.y / polygon.length,
    }),
    { x: 0, y: 0 },
  );
  const heading = {
    x: Math.cos(scenario.target.requiredHeading),
    y: Math.sin(scenario.target.requiredHeading),
  };
  const bodyCorners = corners(box);
  return polygon.some((a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    if (!b) return false;
    const edge = sub(b, a);
    const size = length(edge);
    if (size === 0) return false;
    const tangent = { x: edge.x / size, y: edge.y / size };
    const alignment = Math.abs(dot(tangent, heading));
    const neighbourEdge =
      scenario.manoeuvre === 'parallel' ? alignment < 0.5 : alignment > 0.5;
    if (!neighbourEdge) return false;
    const normal = { x: -tangent.y, y: tangent.x };
    const inwardSign = dot(sub(centre, a), normal) >= 0 ? 1 : -1;
    const projections = bodyCorners.map((point) => dot(sub(point, a), tangent));
    // Outside the finite length of the divider the car is in the aisle,
    // rather than in the adjacent bay.
    if (Math.max(...projections) <= 0 || Math.min(...projections) >= size) {
      return false;
    }
    return bodyCorners.some(
      (point) => inwardSign * dot(sub(point, a), normal) < -tolerance - EPSILON,
    );
  });
}

function kerbOk(scenario: Scenario, box: Obb, tolerance: number): boolean {
  if (scenario.manoeuvre !== 'parallel') return true;
  const edge = scenario.target.kerbEdge;
  if (!edge) return false;
  const direction = sub(edge.to, edge.from);
  const size = length(direction);
  if (size === 0) return false;
  const normal = { x: -direction.y / size, y: direction.x / size };
  const distances = corners(box).map((point) =>
    Math.abs(dot(sub(point, edge.from), normal)),
  );
  // Both ends of the nearer longitudinal side must be close to the kerb.
  return (
    Math.min(
      Math.max(distances[0] ?? Infinity, distances[1] ?? Infinity),
      Math.max(distances[2] ?? Infinity, distances[3] ?? Infinity),
    ) <=
    tolerance + EPSILON
  );
}

/** Pure, instantaneous FR-10 checks using rear-axle state and body geometry. */
export function evaluateParking(
  scenario: Scenario,
  state: Readonly<VehicleState>,
  inContact: boolean,
  config: ParkingConfig = {},
): ParkingCheck {
  const tolerances = config.tolerances ?? DEFAULT_TOLERANCES;
  const box = carObb(state.pose, config.vehicle ?? DEFAULT_VEHICLE_CONFIG);
  const insideSpot = polygonContainsObb(
    scenario.target.polygon,
    box,
    tolerances.position,
  );
  const invasion = invadesNeighbour(scenario, box, tolerances.position);
  const headingOk =
    Math.abs(angleDiff(state.pose.theta, scenario.target.requiredHeading)) <=
    tolerances.angle + EPSILON;
  const nearKerb = kerbOk(scenario, box, tolerances.kerbDistance);
  const stopped = state.v === 0;
  return {
    insideSpot,
    invadesNeighbour: invasion,
    headingOk,
    kerbOk: nearKerb,
    stopped,
    allOk:
      insideSpot && !invasion && headingOk && nearKerb && stopped && !inContact,
  };
}

export interface ParkedEvent {
  readonly type: 'PARKED';
  readonly tick: number;
}

export interface ParkingTrackerResult {
  readonly parked: boolean;
  readonly stationaryTicks: number;
  readonly events: readonly ParkedEvent[];
}

/** Call once per completed simulation tick; reset for every new attempt. */
export class ParkingTracker {
  private tick = 0;
  private stationaryTicks = 0;
  private parked = false;
  private readonly requiredTicks: number;

  constructor(tolerances: Tolerances = DEFAULT_TOLERANCES) {
    this.requiredTicks = Math.ceil(tolerances.stoppedSeconds / TICK_DT);
  }

  update(check: ParkingCheck): ParkingTrackerResult {
    this.tick++;
    this.stationaryTicks = check.stopped ? this.stationaryTicks + 1 : 0;
    const events: ParkedEvent[] = [];
    if (
      !this.parked &&
      check.allOk &&
      this.stationaryTicks >= this.requiredTicks
    ) {
      this.parked = true;
      events.push({ type: 'PARKED', tick: this.tick });
    }
    return {
      parked: this.parked,
      stationaryTicks: this.stationaryTicks,
      events,
    };
  }

  reset(): void {
    this.tick = 0;
    this.stationaryTicks = 0;
    this.parked = false;
  }
}
