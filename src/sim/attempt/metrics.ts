import { angleDiff } from '../math/angle';
import type { KeyEventType } from '../reference/types';
import { TICK_DT } from '../simulation';
import type { Gear, Pose } from '../types';
import { carObb } from '../vehicle/kinematics';
import type { AttemptRecord } from './recorder';

export interface AttemptKeyEvent {
  readonly type: Extract<
    KeyEventType,
    'START_TURN' | 'COUNTER_STEER' | 'STRAIGHTEN'
  >;
  readonly tick: number;
  readonly pose: Readonly<Pose>;
  readonly gear: Gear;
  /** Zero-based, incremented on every actual gear switch, including while stopped. */
  readonly gearSegment: number;
}

export interface AttemptMetrics {
  readonly collisions: number;
  readonly directionChanges: number;
  readonly ticks: number;
  readonly seconds: number;
  /** Absolute perpendicular distance of the body centre to the spot centre line (m). */
  readonly lateralOffset: number;
  /** Absolute shortest angular difference (radians). */
  readonly headingError: number;
  readonly keyEvents: readonly AttemptKeyEvent[];
}

/** Hysteresis prevents noise near centre from repeatedly emitting turn events. */
export function detectKeyEvents(
  record: Pick<AttemptRecord, 'config' | 'initialState' | 'trajectory'>,
): AttemptKeyEvent[] {
  const onset = record.config.vehicle.maxSteer * 0.15;
  const centred = record.config.vehicle.maxSteer * 0.1;
  let gear = record.initialState.gear;
  let gearSegment = 0;
  let turnSign =
    Math.abs(record.initialState.delta) > onset
      ? Math.sign(record.initialState.delta)
      : 0;
  let turning = turnSign !== 0;
  const events: AttemptKeyEvent[] = [];
  for (const [tick, point] of record.trajectory.entries()) {
    if (tick === 0) continue;
    const { state } = point;
    if (state.gear !== gear) {
      gear = state.gear;
      gearSegment++;
      turnSign = 0;
      turning = false;
    }
    const magnitude = Math.abs(state.delta);
    const sign = Math.sign(state.delta);
    let type: AttemptKeyEvent['type'] | undefined;
    if (magnitude > onset && sign !== turnSign) {
      type = turnSign === 0 ? 'START_TURN' : 'COUNTER_STEER';
      turnSign = sign;
      turning = true;
    } else if (magnitude > onset && !turning) {
      type = 'START_TURN';
      turning = true;
    } else if (magnitude < centred && turning) {
      type = 'STRAIGHTEN';
      turning = false;
    }
    if (type)
      events.push({ type, tick, pose: { ...state.pose }, gear, gearSegment });
  }
  return events;
}

export function computeMetrics(record: AttemptRecord): AttemptMetrics {
  const final = record.trajectory.at(-1)?.state ?? record.initialState;
  const polygon = record.scenario.target.polygon;
  if (polygon.length === 0)
    throw new RangeError('Target polygon must not be empty');
  const centre = polygon.reduce(
    (sum, point) => ({
      x: sum.x + point.x / polygon.length,
      y: sum.y + point.y / polygon.length,
    }),
    { x: 0, y: 0 },
  );
  const body = carObb(final.pose, record.config.vehicle);
  const heading = record.scenario.target.requiredHeading;
  let gear = record.initialState.gear;
  let directionChanges = 0;
  for (const point of record.trajectory.slice(1)) {
    if (point.state.gear !== gear) directionChanges++;
    gear = point.state.gear;
  }
  return {
    collisions: record.events.filter((event) => event.type === 'COLLISION')
      .length,
    directionChanges,
    ticks: record.frames.length,
    seconds: record.frames.length * TICK_DT,
    lateralOffset: Math.abs(
      -(body.cx - centre.x) * Math.sin(heading) +
        (body.cy - centre.y) * Math.cos(heading),
    ),
    headingError: Math.abs(angleDiff(final.pose.theta, heading)),
    keyEvents: detectKeyEvents(record),
  };
}
