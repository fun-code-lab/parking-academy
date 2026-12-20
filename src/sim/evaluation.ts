import type { AttemptMetrics } from './attempt/metrics';
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from './config';

export type EvaluationOutcome =
  'CORRECT' | 'COMPLETED_WITH_ERRORS' | 'NOT_COMPLETED';

export interface Evaluation {
  readonly outcome: EvaluationOutcome;
  readonly score: number;
}

/** Evaluate completed metrics; attempt termination and exam timeout belong to the lifecycle. */
export function evaluate(
  metrics: AttemptMetrics,
  referenceMetrics: AttemptMetrics,
  mode: 'guided' | 'practice' | 'exam' | 'challenge',
  parked: boolean,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): Evaluation {
  if (!parked) return { outcome: 'NOT_COMPLETED', score: 0 };

  const extraChanges =
    metrics.directionChanges - referenceMetrics.directionChanges;
  const outcome =
    metrics.collisions === 0 &&
    extraChanges <= config.correctExtraDirectionChanges
      ? 'CORRECT'
      : 'COMPLETED_WITH_ERRORS';
  const directionPenalty = Math.min(
    config.maxDirectionChangePenalty,
    Math.max(0, extraChanges - config.freeDirectionChanges) *
      config.directionChangePenalty,
  );
  const headingPenalty =
    Math.min(1, Math.abs(metrics.headingError) / config.headingErrorLimit) *
    config.maxHeadingPenalty;
  const lateralPenalty =
    Math.min(1, Math.abs(metrics.lateralOffset) / config.lateralOffsetLimit) *
    config.maxLateralPenalty;
  const timePenalty =
    mode === 'exam' && metrics.seconds > config.examPenaltyAfterSeconds
      ? config.examTimePenalty
      : 0;
  const score =
    config.initialScore -
    metrics.collisions * config.collisionPenalty -
    directionPenalty -
    headingPenalty -
    lateralPenalty -
    timePenalty;
  return { outcome, score: Math.max(0, Math.min(100, score)) };
}
