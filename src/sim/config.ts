import { degreesToRadians } from './math/angle';

/** Distances in metres, angles in radians, time in seconds, speeds in m/s. */
export interface VehicleConfig {
  readonly length: number;
  readonly width: number;
  readonly wheelbase: number;
  readonly rearOverhang: number;
  readonly maxSteer: number;
  readonly fullLockSeconds: number;
  readonly steeringRatio: number;
}

export interface PhysicsConfig {
  readonly maxSpeedD: number;
  readonly maxSpeedR: number;
  readonly acceleration: number;
  readonly coastDeceleration: number;
  readonly brakeDeceleration: number;
  readonly stoppedSpeed: number;
  readonly tick: number;
}

export interface Tolerances {
  readonly position: number;
  readonly angle: number;
  readonly stoppedSeconds: number;
  readonly kerbDistance: number;
}

export interface ScoringConfig {
  readonly initialScore: number;
  readonly collisionPenalty: number;
  readonly freeDirectionChanges: number;
  readonly directionChangePenalty: number;
  readonly maxDirectionChangePenalty: number;
  readonly maxHeadingPenalty: number;
  readonly headingErrorLimit: number;
  readonly maxLateralPenalty: number;
  readonly lateralOffsetLimit: number;
  readonly examTimePenalty: number;
  readonly examPenaltyAfterSeconds: number;
  readonly examTimeLimitSeconds: number;
  readonly correctExtraDirectionChanges: number;
}

export interface DiagnosisConfig {
  readonly eventDistance: number;
  readonly minimumSteerRatio: number;
  readonly lateralOffset: number;
  readonly headingError: number;
}

export const DEFAULT_DIAGNOSIS_CONFIG: DiagnosisConfig = Object.freeze({
  eventDistance: 0.5,
  minimumSteerRatio: 0.7,
  lateralOffset: 0.25,
  headingError: degreesToRadians(3),
});

export const DEFAULT_VEHICLE_CONFIG: VehicleConfig = Object.freeze({
  length: 4.2,
  width: 1.8,
  wheelbase: 2.6,
  rearOverhang: 0.75,
  maxSteer: degreesToRadians(35),
  fullLockSeconds: 1.5,
  steeringRatio: 15,
});

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = Object.freeze({
  maxSpeedD: 6 / 3.6,
  maxSpeedR: 4 / 3.6,
  acceleration: 0.8,
  coastDeceleration: 0.6,
  brakeDeceleration: 3,
  stoppedSpeed: 0.01,
  tick: 1 / 60,
});

export const DEFAULT_TOLERANCES: Tolerances = Object.freeze({
  position: 0.05,
  angle: degreesToRadians(5),
  stoppedSeconds: 1,
  kerbDistance: 0.55,
});

export const DEFAULT_SCORING_CONFIG: ScoringConfig = Object.freeze({
  initialScore: 100,
  collisionPenalty: 25,
  freeDirectionChanges: 1,
  directionChangePenalty: 5,
  maxDirectionChangePenalty: 20,
  maxHeadingPenalty: 10,
  headingErrorLimit: degreesToRadians(5),
  maxLateralPenalty: 10,
  lateralOffsetLimit: 0.5,
  examTimePenalty: 10,
  examPenaltyAfterSeconds: 180,
  examTimeLimitSeconds: 300,
  correctExtraDirectionChanges: 2,
});
