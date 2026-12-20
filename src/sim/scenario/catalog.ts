import { mirrorScenario } from './mirror';
import {
  CHALLENGE_PERP_GEOMETRY,
  createPerpRevRight,
} from './templates/perpRev';
import { createPerpFwdRight } from './templates/perpFwd';
import {
  CHALLENGE_PARALLEL_GEOMETRY,
  createParRevRight,
} from './templates/parRev';
import { CHALLENGE_ANGLED_GEOMETRY } from './templates/angled';
import { createAngFwdRight } from './templates/angFwd';
import { createAngRevRight } from './templates/angRev';
import type { Scenario } from './types';

export interface ScenarioOptions {
  /** Load the narrow challenge geometry (FR-29) instead of the default one. */
  readonly challenge?: boolean;
}

/** The challenge geometry of each template: same spots, less room (FR-29). */
export const CHALLENGE_GEOMETRY = Object.freeze({
  perpendicular: CHALLENGE_PERP_GEOMETRY,
  parallel: CHALLENGE_PARALLEL_GEOMETRY,
  angled: CHALLENGE_ANGLED_GEOMETRY,
});

const TEMPLATES: readonly {
  readonly normal: () => Scenario;
  readonly challenge: () => Scenario;
}[] = [
  {
    normal: () => createPerpRevRight(),
    challenge: () => createPerpRevRight(CHALLENGE_GEOMETRY.perpendicular),
  },
  {
    normal: () => createPerpFwdRight(),
    challenge: () => createPerpFwdRight(CHALLENGE_GEOMETRY.perpendicular),
  },
  {
    normal: () => createParRevRight(),
    challenge: () => createParRevRight(CHALLENGE_GEOMETRY.parallel),
  },
  {
    normal: () => createAngFwdRight(),
    challenge: () => createAngFwdRight(CHALLENGE_GEOMETRY.angled),
  },
  {
    normal: () => createAngRevRight(),
    challenge: () => createAngRevRight(CHALLENGE_GEOMETRY.angled),
  },
];

/**
 * A challenge scenario keeps the id of its normal variant (the mode tells them
 * apart) but has its own reference script, `<template>-challenge-<side>`.
 */
function asChallenge(right: Scenario): Scenario {
  return {
    ...right,
    referenceScriptId: right.referenceScriptId.replace(
      /-right$/,
      '-challenge-right',
    ),
  };
}

/** Return fresh plain data so consumers cannot change subsequent loads. */
export function listScenarios(
  options: ScenarioOptions = {},
): readonly Scenario[] {
  return TEMPLATES.flatMap((template) => {
    const right = options.challenge
      ? asChallenge(template.challenge())
      : template.normal();
    return [right, mirrorScenario(right)];
  });
}

export function getScenario(
  id: string,
  options: ScenarioOptions = {},
): Scenario {
  const scenario = listScenarios(options).find(
    (candidate) => candidate.id === id,
  );
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  return scenario;
}
