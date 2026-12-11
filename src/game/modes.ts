export type Mode = 'guided' | 'practice' | 'exam';

export interface ModeRules {
  readonly hints: boolean;
  readonly ghost: boolean;
  readonly referencePath: boolean;
  readonly centerKey: boolean;
  readonly invasionWarning: boolean;
  readonly collisionWarning: boolean;
  /** Simulation seconds; null means unlimited. */
  readonly timeLimit: number | null;
}

export type View = 'top-down' | 'first-person';

/** FR-22: the first-person minimap is an aid, so exam mode hides it. */
export const MINIMAP_ALLOWED: Readonly<Record<Mode, boolean>> = Object.freeze({
  guided: true,
  practice: true,
  exam: false,
});

/** Parking sensors are a driving aid, so exam mode hides them. */
export const SENSORS_ALLOWED: Readonly<Record<Mode, boolean>> = Object.freeze({
  guided: true,
  practice: true,
  exam: false,
});

export const MODE_RULES: Readonly<Record<Mode, Readonly<ModeRules>>> =
  Object.freeze({
    guided: Object.freeze({
      hints: true,
      ghost: true,
      referencePath: true,
      centerKey: true,
      invasionWarning: true,
      collisionWarning: true,
      timeLimit: null,
    }),
    practice: Object.freeze({
      hints: false,
      ghost: false,
      referencePath: false,
      centerKey: false,
      invasionWarning: true,
      collisionWarning: true,
      timeLimit: null,
    }),
    exam: Object.freeze({
      hints: false,
      ghost: false,
      referencePath: false,
      centerKey: false,
      invasionWarning: false,
      collisionWarning: true,
      timeLimit: 300,
    }),
  });
