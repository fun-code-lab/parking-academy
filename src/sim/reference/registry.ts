import { mirrorScript } from './runner';
import { CHALLENGE_REFERENCE_SCRIPTS, REFERENCE_SCRIPTS } from './scripts';
import type { ReferenceScript } from './types';

function copyScript(script: ReferenceScript): ReferenceScript {
  return {
    id: script.id,
    segments: script.segments.map((segment) => ({
      ...segment,
      input: { ...segment.input },
      ...(segment.event ? { event: { ...segment.event } } : {}),
    })),
  };
}

/** Build a detached registry of right scripts and their generated left variants. */
export function createReferenceScriptRegistry(
  rightScripts: readonly ReferenceScript[],
): (scenarioId: string) => ReferenceScript {
  const scripts = new Map<string, ReferenceScript>();
  for (const script of rightScripts) {
    if (!script.id.endsWith('-right') || scripts.has(script.id)) {
      throw new Error(`Invalid or duplicate right-hand script: ${script.id}`);
    }
    const left = mirrorScript(script);
    scripts.set(script.id, copyScript(script));
    scripts.set(left.id, left);
  }
  return (scenarioId) => {
    const script = scripts.get(scenarioId);
    if (!script) throw new Error(`Unknown reference script: ${scenarioId}`);
    return copyScript(script);
  };
}

/** Normal and challenge (FR-29) references, looked up by `referenceScriptId`. */
export const getReferenceScript = createReferenceScriptRegistry([
  ...REFERENCE_SCRIPTS,
  ...CHALLENGE_REFERENCE_SCRIPTS,
]);
