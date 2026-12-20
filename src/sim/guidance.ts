import {
  DEFAULT_TOLERANCES,
  DEFAULT_VEHICLE_CONFIG,
  type VehicleConfig,
} from './config';
import { angleDiff, degreesToRadians } from './math/angle';
import { polygonContainsObb } from './math/polygon';
import { add, dot, length, scale, sub, type Vec2 } from './math/vec2';
import type { KeyEvent, KeyEventType, ScriptResult } from './reference/types';
import type { Scenario } from './scenario/types';
import type { Gear, Pose, VehicleState } from './types';
import { carObb } from './vehicle/kinematics';

export interface EventRef {
  readonly event: KeyEventType;
  /** Zero-based occurrence among events of this type. */
  readonly index: number;
}

/** Serializable conditions: all positions come from the reference or target. */
export type GuidancePredicate =
  | {
      readonly kind: 'nearPoint';
      readonly eventRef: EventRef;
      readonly radius: number;
    }
  /** The car has reached the marker's cross line, at any lateral offset. */
  | {
      readonly kind: 'reachedPoint';
      readonly eventRef: EventRef;
      /** Metres before the marker at which it already counts as reached. */
      readonly lead: number;
    }
  /** Stopped level with the marker, within a longitudinal tolerance. */
  | {
      readonly kind: 'stoppedAt';
      readonly eventRef: EventRef;
      readonly tolerance: number;
    }
  | { readonly kind: 'gearIs'; readonly gear: Gear }
  | {
      readonly kind: 'steerAtLeast';
      readonly fraction: number;
      readonly side: 'left' | 'right';
    }
  | { readonly kind: 'steerCentred'; readonly tolerance: number }
  | { readonly kind: 'headingErrorBelow'; readonly degrees: number }
  | { readonly kind: 'insideSpot' | 'stopped' }
  | { readonly kind: 'all'; readonly conditions: readonly GuidancePredicate[] };

export interface GuidanceStep {
  readonly hintKey: string;
  readonly params?: Readonly<Record<string, string | number>>;
  /** Next teaching marker, also used for the ghost and overshoot check. */
  readonly marker?: EventRef;
  /** Omitted only on the final, persistent hint. */
  readonly completeWhen?: GuidancePredicate;
}

export interface GuidanceResult {
  readonly hintKey: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly ghostPose?: Readonly<Pose>;
  readonly corrective: boolean;
  readonly stepIndex: number;
}

export function referenceEvent(
  reference: ScriptResult,
  ref: EventRef,
): KeyEvent {
  const event = reference.events.filter(
    (candidate) => candidate.type === ref.event,
  )[ref.index];
  if (!Number.isSafeInteger(ref.index) || ref.index < 0 || !event) {
    throw new RangeError(
      `Missing guidance event ${ref.event}[${String(ref.index)}]`,
    );
  }
  return event;
}

export function evaluateGuidancePredicate(
  predicate: GuidancePredicate,
  state: Readonly<VehicleState>,
  scenario: Scenario,
  reference: ScriptResult,
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): boolean {
  switch (predicate.kind) {
    case 'all':
      return predicate.conditions.every((condition) =>
        evaluateGuidancePredicate(
          condition,
          state,
          scenario,
          reference,
          vehicle,
        ),
      );
    case 'nearPoint':
      return (
        length(
          sub(state.pose, referenceEvent(reference, predicate.eventRef).pose),
        ) <=
        predicate.radius + 1e-12
      );
    case 'reachedPoint':
      return (
        distanceAlong(
          state,
          referenceEvent(reference, predicate.eventRef),
          reference,
        ) >=
        -predicate.lead - 1e-12
      );
    case 'stoppedAt':
      return (
        state.v === 0 &&
        Math.abs(
          distanceAlong(
            state,
            referenceEvent(reference, predicate.eventRef),
            reference,
          ),
        ) <=
          predicate.tolerance + 1e-12
      );
    case 'gearIs':
      return state.gear === predicate.gear;
    case 'steerAtLeast':
      return (
        state.delta * (predicate.side === 'left' ? 1 : -1) >=
        predicate.fraction * vehicle.maxSteer - 1e-12
      );
    case 'steerCentred':
      // Like the simulation, steering tolerances are expressed in radians.
      return Math.abs(state.delta) <= predicate.tolerance + 1e-12;
    case 'headingErrorBelow':
      return (
        Math.abs(angleDiff(state.pose.theta, scenario.target.requiredHeading)) <
        degreesToRadians(predicate.degrees)
      );
    case 'insideSpot':
      return polygonContainsObb(
        scenario.target.polygon,
        carObb(state.pose, vehicle),
        DEFAULT_TOLERANCES.position,
      );
    case 'stopped':
      return state.v === 0;
  }
}

function mirrorPredicate(predicate: GuidancePredicate): GuidancePredicate {
  if (predicate.kind === 'all') {
    return {
      ...predicate,
      conditions: predicate.conditions.map(mirrorPredicate),
    };
  }
  if (predicate.kind === 'steerAtLeast') {
    return { ...predicate, side: predicate.side === 'left' ? 'right' : 'left' };
  }
  return structuredClone(predicate);
}

/** Directional hint keys use a .left/.right suffix; other keys are side-neutral. */
export function mirrorGuidanceStep(step: GuidanceStep): GuidanceStep {
  const hintKey = step.hintKey.endsWith('.right')
    ? `${step.hintKey.slice(0, -6)}.left`
    : step.hintKey.endsWith('.left')
      ? `${step.hintKey.slice(0, -5)}.right`
      : step.hintKey;
  return {
    ...structuredClone(step),
    hintKey,
    ...(step.completeWhen
      ? { completeWhen: mirrorPredicate(step.completeWhen) }
      : {}),
  };
}

/** Stops at the first segment in range: this runs on every guided tick. */
function isNearPath(
  point: Vec2,
  reference: ScriptResult,
  limit: number,
): boolean {
  for (const [index, sample] of reference.trajectory.entries()) {
    const a = sample.rear;
    const b = reference.trajectory[index + 1]?.rear ?? a;
    const edge = sub(b, a);
    const squaredLength = dot(edge, edge);
    const fraction =
      squaredLength === 0
        ? 0
        : Math.max(0, Math.min(1, dot(sub(point, a), edge) / squaredLength));
    if (length(sub(point, add(a, scale(edge, fraction)))) <= limit) return true;
  }
  return false;
}

/** Use the reference approach direction, even if the player changes gear. */
function approachTangent(event: KeyEvent, reference: ScriptResult): Vec2 {
  for (let tick = event.tick; tick > 0; tick--) {
    const current = reference.trajectory[tick];
    const previous = reference.trajectory[tick - 1];
    if (!current || !previous) continue;
    const movement = sub(current.rear, previous.rear);
    const size = length(movement);
    if (size > 1e-12) return scale(movement, 1 / size);
  }
  const direction =
    event.type === 'GEAR_R'
      ? -1
      : reference.trajectory[event.tick]?.state.gear === 'R'
        ? -1
        : 1;
  return {
    x: direction * Math.cos(event.pose.theta),
    y: direction * Math.sin(event.pose.theta),
  };
}

/** Signed metres past the marker, measured along the reference approach. */
function distanceAlong(
  state: Readonly<VehicleState>,
  event: KeyEvent,
  reference: ScriptResult,
): number {
  return dot(sub(state.pose, event.pose), approachTangent(event, reference));
}

function stopCondition(
  predicate: GuidancePredicate | undefined,
): Extract<GuidancePredicate, { kind: 'stoppedAt' }> | undefined {
  if (predicate?.kind === 'stoppedAt') return predicate;
  if (predicate?.kind !== 'all') return undefined;
  return predicate.conditions.map(stopCondition).find(Boolean);
}

function headingCondition(
  predicate: GuidancePredicate | undefined,
): Extract<GuidancePredicate, { kind: 'headingErrorBelow' }> | undefined {
  if (predicate?.kind === 'headingErrorBelow') return predicate;
  if (predicate?.kind !== 'all') return undefined;
  return predicate.conditions.map(headingCondition).find(Boolean);
}

/** Deterministic, monotonic teaching progress. Construct/reset for each attempt. */
export class GuidanceEngine {
  private readonly scenario: Scenario;
  private readonly reference: ScriptResult;
  private readonly vehicle: VehicleConfig;
  private stepIndex = 0;

  constructor(
    scenario: Scenario,
    reference: ScriptResult,
    vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
  ) {
    this.scenario = structuredClone(scenario);
    this.reference = structuredClone(reference);
    this.vehicle = { ...vehicle };
    const steps = this.scenario.guidance;
    if (
      steps.length === 0 ||
      steps.at(-1)?.completeWhen ||
      steps.slice(0, -1).some((step) => !step.completeWhen)
    ) {
      throw new Error(
        'Guidance requires completing steps followed by one final hint',
      );
    }
    for (const step of steps) {
      if (step.marker) referenceEvent(this.reference, step.marker);
    }
  }

  private correction(
    step: GuidanceStep,
    state: Readonly<VehicleState>,
  ): string | undefined {
    if (!isNearPath(state.pose, this.reference, 1.5 + 1e-12))
      return 'hint.corrective.path';
    if (step.marker) {
      const along = distanceAlong(
        state,
        referenceEvent(this.reference, step.marker),
        this.reference,
      );
      // A turning point is far less forgiving than an ordinary marker.
      const stop = stopCondition(step.completeWhen);
      if (along > (stop?.tolerance ?? 1.5) + 1e-12) {
        return 'hint.corrective.overshoot';
      }
      if (stop && state.v === 0 && along < -stop.tolerance - 1e-12) {
        return 'hint.corrective.short';
      }
      // Stopped at the end of a movement but crooked: it can never complete.
      const heading = headingCondition(step.completeWhen);
      if (
        heading &&
        state.v === 0 &&
        Math.abs(state.delta) <= 0.01 &&
        along >= -0.5 &&
        !evaluateGuidancePredicate(
          heading,
          state,
          this.scenario,
          this.reference,
          this.vehicle,
        )
      ) {
        return 'hint.corrective.crooked';
      }
    }
    return undefined;
  }

  update(state: Readonly<VehicleState>): GuidanceResult {
    let step = this.scenario.guidance[this.stepIndex];
    if (!step) throw new Error('Missing guidance step');
    let correctiveKey = this.correction(step, state);
    // At most one transition per update keeps every teaching step observable.
    if (
      !correctiveKey &&
      step.completeWhen &&
      evaluateGuidancePredicate(
        step.completeWhen,
        state,
        this.scenario,
        this.reference,
        this.vehicle,
      )
    ) {
      this.stepIndex++;
      step = this.scenario.guidance[this.stepIndex];
      if (!step) throw new Error('Missing final guidance hint');
      correctiveKey = this.correction(step, state);
    }
    return {
      hintKey: correctiveKey ?? step.hintKey,
      params: correctiveKey ? {} : { ...step.params },
      ...(step.marker
        ? { ghostPose: { ...referenceEvent(this.reference, step.marker).pose } }
        : {}),
      corrective: correctiveKey !== undefined,
      stepIndex: this.stepIndex,
    };
  }

  reset(): void {
    this.stepIndex = 0;
  }
}
