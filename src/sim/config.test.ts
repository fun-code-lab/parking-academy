import {
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_SCORING_CONFIG,
  DEFAULT_TOLERANCES,
  DEFAULT_VEHICLE_CONFIG,
} from './config';

it('default max steer gives rear radius approximately 3.71 m', () => {
  const { wheelbase, maxSteer } = DEFAULT_VEHICLE_CONFIG;
  expect(wheelbase / Math.tan(maxSteer)).toBeCloseTo(3.71, 2);
});

it('default vehicle and physics values equal SPEC section 5.3 in SI units', () => {
  expect(DEFAULT_VEHICLE_CONFIG).toEqual({
    length: 4.2,
    width: 1.8,
    wheelbase: 2.6,
    rearOverhang: 0.75,
    maxSteer: (35 * Math.PI) / 180,
    fullLockSeconds: 1.5,
    steeringRatio: 15,
  });
  expect(DEFAULT_PHYSICS_CONFIG).toEqual({
    maxSpeedD: 6 / 3.6,
    maxSpeedR: 4 / 3.6,
    acceleration: 0.8,
    coastDeceleration: 0.6,
    brakeDeceleration: 3,
    stoppedSpeed: 0.01,
    tick: 1 / 60,
  });
});

it('parking tolerances and scoring defaults equal FR-10 and FR-15', () => {
  expect(DEFAULT_TOLERANCES).toEqual({
    position: 0.05,
    angle: (5 * Math.PI) / 180,
    stoppedSeconds: 1,
    kerbDistance: 0.55,
  });
  expect(DEFAULT_SCORING_CONFIG).toEqual({
    initialScore: 100,
    collisionPenalty: 25,
    freeDirectionChanges: 1,
    directionChangePenalty: 5,
    maxDirectionChangePenalty: 20,
    maxHeadingPenalty: 10,
    headingErrorLimit: (5 * Math.PI) / 180,
    maxLateralPenalty: 10,
    lateralOffsetLimit: 0.5,
    examTimePenalty: 10,
    examPenaltyAfterSeconds: 180,
    examTimeLimitSeconds: 300,
    correctExtraDirectionChanges: 2,
  });
});

it('shared default configuration objects are frozen', () => {
  for (const config of [
    DEFAULT_VEHICLE_CONFIG,
    DEFAULT_PHYSICS_CONFIG,
    DEFAULT_TOLERANCES,
    DEFAULT_SCORING_CONFIG,
  ]) {
    expect(Object.isFrozen(config)).toBe(true);
  }
});
