import {
  computeMetrics,
  detectKeyEvents,
  type AttemptKeyEvent,
} from './attempt/metrics';
import type { AttemptRecord } from './attempt/recorder';
import {
  DEFAULT_DIAGNOSIS_CONFIG,
  DEFAULT_VEHICLE_CONFIG,
  type DiagnosisConfig,
} from './config';
import type { ScriptResult, TrajectoryPoint } from './reference/types';
import type { Scenario } from './scenario/types';

export const DIAGNOSIS_CODES = [
  'diag.clean',
  'diag.collision.forward',
  'diag.collision.reverse',
  'diag.missing.startTurn',
  'diag.missing.counterSteer',
  'diag.missing.straighten',
  'diag.early',
  'diag.late',
  'diag.insufficientSteer',
  'diag.position.lateral',
  'diag.position.heading',
] as const;

export interface Diagnosis {
  readonly code: (typeof DIAGNOSIS_CODES)[number];
  /** Distances are numbers rounded to 0.1 m; the UI can format one decimal. */
  readonly params: Readonly<Record<string, number | string>>;
  /** Completed attempt tick, when a corresponding event exists. */
  readonly tick?: number;
  readonly referenceTick?: number;
  readonly eventType?: AttemptKeyEvent['type'];
  readonly gearSegment?: number;
}

const missingCodes = {
  START_TURN: 'diag.missing.startTurn',
  COUNTER_STEER: 'diag.missing.counterSteer',
  STRAIGHTEN: 'diag.missing.straighten',
} as const;

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Ignore only floating-point roundoff when a computed value is on a boundary. */
function exceeds(value: number, limit: number): boolean {
  return value - limit > 8 * Number.EPSILON * Math.max(1, value, limit);
}

/** Stop at the next steering event or gear change, so later full lock cannot
 * hide insufficient steering in an earlier turn. */
function peakSteer(
  trajectory: readonly TrajectoryPoint[],
  events: readonly AttemptKeyEvent[],
  index: number,
): number {
  const event = events[index];
  if (!event) return 0;
  const end = events[index + 1]?.tick ?? trajectory.length;
  let peak = 0;
  for (let tick = event.tick; tick < end; tick++) {
    const point = trajectory[tick];
    if (!point || point.state.gear !== event.gear) break;
    peak = Math.max(peak, Math.abs(point.state.delta));
  }
  return peak;
}

/** Pure, deterministic coaching in priority order, capped at three messages. */
export function diagnose(
  attempt: AttemptRecord,
  reference: ScriptResult,
  scenario: Scenario,
  config: DiagnosisConfig = DEFAULT_DIAGNOSIS_CONFIG,
): Diagnosis[] {
  const initialState = reference.trajectory[0]?.state;
  if (!initialState)
    throw new RangeError('Reference trajectory must not be empty');
  // Script labels mark input onset. Use the same threshold crossings on both
  // paths: comparing a label with a detected event would penalise steering ramp time.
  const detectedReferenceEvents = detectKeyEvents({
    initialState,
    trajectory: reference.trajectory,
    config: { ...attempt.config, vehicle: DEFAULT_VEHICLE_CONFIG },
  });
  let gearSegment = 0;
  let gear = initialState.gear;
  const referenceSegments = reference.trajectory.map(({ state }) => {
    if (state.gear !== gear) gearSegment++;
    gear = state.gear;
    return gearSegment;
  });
  const referenceEvents: AttemptKeyEvent[] = [];
  let referenceCursor = 0;
  for (const label of reference.events) {
    if (
      label.type !== 'START_TURN' &&
      label.type !== 'COUNTER_STEER' &&
      label.type !== 'STRAIGHTEN'
    )
      continue;
    const point = reference.trajectory[label.tick];
    const segment = referenceSegments[label.tick];
    if (!point || segment === undefined)
      throw new RangeError('Reference event tick is outside its trajectory');
    const matchIndex = detectedReferenceEvents.findIndex(
      (event, index) =>
        index >= referenceCursor &&
        event.tick >= label.tick &&
        event.type === label.type &&
        event.gearSegment === segment,
    );
    const detected = detectedReferenceEvents[matchIndex];
    if (detected) referenceCursor = matchIndex + 1;
    referenceEvents.push(
      detected ?? {
        type: label.type,
        tick: label.tick,
        pose: label.pose,
        gear: point.state.gear,
        gearSegment: segment,
      },
    );
  }
  const metrics = computeMetrics({ ...attempt, scenario });
  const actualEvents = metrics.keyEvents;
  const collisions: Diagnosis[] = attempt.events
    .filter((event) => event.type === 'COLLISION')
    .map((event) => ({
      code:
        event.gear === 'R'
          ? 'diag.collision.reverse'
          : 'diag.collision.forward',
      params: { obstacle: event.obstacleId },
      tick: event.tick,
    }));
  const missing: Diagnosis[] = [];
  const timing: Diagnosis[] = [];
  const steering: Diagnosis[] = [];
  const positioning: Diagnosis[] = [];
  let cursor = 0;
  for (const [index, expected] of referenceEvents.entries()) {
    const matchIndex = actualEvents.findIndex(
      (event, candidate) =>
        candidate >= cursor &&
        event.type === expected.type &&
        event.gearSegment === expected.gearSegment &&
        event.gear === expected.gear,
    );
    const actual = actualEvents[matchIndex];
    const context = {
      referenceTick: expected.tick,
      eventType: expected.type,
      gearSegment: expected.gearSegment,
    };
    if (!actual) {
      missing.push({
        code: missingCodes[expected.type],
        params: {},
        ...context,
      });
      continue;
    }
    cursor = matchIndex + 1;
    // The bicycle's rear axle moves along heading in D and against it in R.
    // This tangent remains defined at stationary steering events.
    const direction = expected.gear === 'D' ? 1 : -1;
    const offset =
      direction *
      ((actual.pose.x - expected.pose.x) * Math.cos(expected.pose.theta) +
        (actual.pose.y - expected.pose.y) * Math.sin(expected.pose.theta));
    if (exceeds(Math.abs(offset), config.eventDistance)) {
      timing.push({
        code: offset > 0 ? 'diag.late' : 'diag.early',
        params: { distance: roundTenth(Math.abs(offset)) },
        tick: actual.tick,
        ...context,
      });
    }
    if (
      expected.type !== 'STRAIGHTEN' &&
      peakSteer(attempt.trajectory, actualEvents, matchIndex) <
        config.minimumSteerRatio *
          peakSteer(reference.trajectory, referenceEvents, index)
    ) {
      steering.push({
        code: 'diag.insufficientSteer',
        params: {},
        tick: actual.tick,
        ...context,
      });
    }
  }
  if (exceeds(metrics.lateralOffset, config.lateralOffset)) {
    positioning.push({
      code: 'diag.position.lateral',
      params: { distance: roundTenth(metrics.lateralOffset) },
    });
  }
  if (exceeds(metrics.headingError, config.headingError)) {
    positioning.push({
      code: 'diag.position.heading',
      params: { angle: roundTenth((metrics.headingError * 180) / Math.PI) },
    });
  }
  const diagnoses = [
    ...collisions,
    ...missing,
    ...timing,
    ...steering,
    ...positioning,
  ];
  return diagnoses.length
    ? diagnoses.slice(0, 3)
    : [{ code: 'diag.clean', params: {} }];
}
