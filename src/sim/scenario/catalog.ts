import { mirrorScenario } from './mirror';
import { createPerpRevRight } from './templates/perpRev';
import { createPerpFwdRight } from './templates/perpFwd';
import { createParRevRight } from './templates/parRev';
import { createAngFwdRight } from './templates/angFwd';
import { createAngRevRight } from './templates/angRev';
import type { Scenario } from './types';

/** Return fresh plain data so consumers cannot change subsequent loads. */
export function listScenarios(): readonly Scenario[] {
  return [
    createPerpRevRight,
    createPerpFwdRight,
    createParRevRight,
    createAngFwdRight,
    createAngRevRight,
  ].flatMap((create) => {
    const right = create();
    return [right, mirrorScenario(right)];
  });
}

export function getScenario(id: string): Scenario {
  const scenario = listScenarios().find((candidate) => candidate.id === id);
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  return scenario;
}
