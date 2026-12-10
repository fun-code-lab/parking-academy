import type { AttemptMetrics } from './attempt/metrics';
import { DEFAULT_SCORING_CONFIG } from './config';
import { evaluate } from './evaluation';
import { degreesToRadians } from './math/angle';

const reference: AttemptMetrics = {
  collisions: 0,
  directionChanges: 2,
  ticks: 600,
  seconds: 10,
  lateralOffset: 0,
  headingError: 0,
  keyEvents: [],
};

describe('evaluation', () => {
  it('reference-like attempt is CORRECT with score >= 90', () => {
    const result = evaluate(
      { ...reference, headingError: degreesToRadians(1), lateralOffset: 0.1 },
      reference,
      'guided',
      true,
    );
    expect(result).toEqual({ outcome: 'CORRECT', score: 96 });
    expect(result.score).toBeGreaterThanOrEqual(90);
  });

  it('one collision gives COMPLETED_WITH_ERRORS and -25', () => {
    expect(
      evaluate({ ...reference, collisions: 1 }, reference, 'practice', true),
    ).toEqual({ outcome: 'COMPLETED_WITH_ERRORS', score: 75 });
  });

  it.each([
    [0, 'CORRECT', 100],
    [1, 'CORRECT', 100],
    [2, 'CORRECT', 95],
    [3, 'COMPLETED_WITH_ERRORS', 90],
  ])(
    'evaluates %i direction changes beyond reference',
    (extra, outcome, score) => {
      expect(
        evaluate(
          {
            ...reference,
            directionChanges: reference.directionChanges + extra,
          },
          reference,
          'practice',
          true,
        ),
      ).toEqual({ outcome, score });
    },
  );

  it('extra direction change penalty is capped at -20', () => {
    expect(
      evaluate(
        { ...reference, directionChanges: 100 },
        reference,
        'guided',
        true,
      ),
    ).toEqual({ outcome: 'COMPLETED_WITH_ERRORS', score: 80 });
  });

  it.each(['guided', 'practice', 'exam'] as const)(
    'not parked gives NOT_COMPLETED and 0 in %s',
    (mode) => {
      expect(evaluate(reference, reference, mode, false)).toEqual({
        outcome: 'NOT_COMPLETED',
        score: 0,
      });
    },
  );

  it.each(['guided', 'practice', 'exam'] as const)(
    'applies time penalty only after 3 min in exam (%s)',
    (mode) => {
      expect(
        evaluate({ ...reference, seconds: 180 }, reference, mode, true).score,
      ).toBe(100);
      expect(
        evaluate({ ...reference, seconds: 180 + 1 / 60 }, reference, mode, true)
          .score,
      ).toBe(mode === 'exam' ? 90 : 100);
    },
  );

  it.each([0, 0.5, 1, 2])(
    'scales and caps heading and lateral penalties at fraction %s',
    (fraction) => {
      expect(
        evaluate(
          {
            ...reference,
            headingError: degreesToRadians(5) * fraction,
            lateralOffset: 0.5 * fraction,
          },
          reference,
          'practice',
          true,
        ),
      ).toEqual({
        outcome: 'CORRECT',
        score: 100 - 20 * Math.min(1, fraction),
      });
    },
  );

  it('adds penalties and clamps the score to zero', () => {
    expect(
      evaluate(
        {
          ...reference,
          collisions: 4,
          directionChanges: 10,
          headingError: degreesToRadians(5),
          lateralOffset: 0.5,
          seconds: 181,
        },
        reference,
        'exam',
        true,
      ),
    ).toEqual({ outcome: 'COMPLETED_WITH_ERRORS', score: 0 });
  });

  it('uses supplied scoring configuration without mutating metrics', () => {
    const metrics = Object.freeze({
      ...reference,
      collisions: 1,
      directionChanges: 5,
    });
    expect(
      evaluate(metrics, Object.freeze(reference), 'practice', true, {
        ...DEFAULT_SCORING_CONFIG,
        collisionPenalty: 7,
        freeDirectionChanges: 3,
        correctExtraDirectionChanges: 4,
      }),
    ).toEqual({ outcome: 'COMPLETED_WITH_ERRORS', score: 93 });
    expect(
      evaluate(reference, reference, 'guided', true, {
        ...DEFAULT_SCORING_CONFIG,
        initialScore: 120,
      }).score,
    ).toBe(100);
  });
});
