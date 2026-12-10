import { GuidanceEngine } from './guidance';
import { getReferenceScript } from './reference/registry';
import { runScript } from './reference/runner';
import { listScenarios } from './scenario/catalog';

// A person never drives exactly over the reference: shift the whole attempt.
const OFFSET = 0.15;
const offsets = [
  [OFFSET, 0],
  [-OFFSET, 0],
  [0, OFFSET],
  [0, -OFFSET],
] as const;

describe('guidance with human imprecision', () => {
  for (const scenario of listScenarios()) {
    const reference = runScript(
      scenario,
      getReferenceScript(scenario.referenceScriptId),
    );
    it.each(offsets)(
      `walks every step when driven (%f, %f) m off the reference: ${scenario.id}`,
      (dx, dy) => {
        const engine = new GuidanceEngine(scenario, reference);
        let last = 0;
        for (const { state } of reference.trajectory) {
          const pose = {
            ...state.pose,
            x: state.pose.x + dx,
            y: state.pose.y + dy,
          };
          last = engine.update({ ...state, pose }).stepIndex;
        }
        expect(last).toBe(scenario.guidance.length - 1);
      },
    );
  }

  const scenario = listScenarios().find((item) => item.id === 'perp-rev-right');
  if (!scenario) throw new Error('Missing scenario');
  const reference = runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  );
  const marker = reference.events.find((event) => event.type === 'GEAR_R');
  if (!marker) throw new Error('Missing turning point');

  it('a crooked car is still told to stop, then to correct', () => {
    const engine = new GuidanceEngine(scenario, reference);
    let hint = '';
    for (const { state } of reference.trajectory) {
      // Same path, but the body stays 8 degrees off once the wheel is straight.
      const late = hint.startsWith('hint.straighten') || hint === 'hint.stop';
      const theta = state.pose.theta + (late ? -0.14 : 0);
      const pose = { ...state.pose, theta };
      hint = engine.update({ ...state, pose }).hintKey;
      if (hint === 'hint.corrective.crooked') break;
    }
    expect(hint).toBe('hint.corrective.crooked');
  });

  it.each([
    [-0.5, 'hint.corrective.short'],
    [0.5, 'hint.corrective.overshoot'],
  ])(
    'stopping %f m from the turning point asks to adjust',
    (error, hintKey) => {
      const engine = new GuidanceEngine(scenario, reference);
      const at = (x: number, v: number) =>
        engine.update({
          pose: { ...marker.pose, x },
          gear: 'D',
          v,
          delta: 0,
        });
      at(marker.pose.x - 1, 1);
      expect(at(marker.pose.x + error, 0).hintKey).toBe(hintKey);
      expect(at(marker.pose.x, 0).hintKey).toBe('hint.select.reverse');
    },
  );
});
