import type { Scenario } from '../types';
import { forwardGuidance } from './guidanceSteps';
import {
  createPerpRevRight,
  DEFAULT_PERP_REV_GEOMETRY,
  type PerpRevGeometry,
} from './perpRev';

export function createPerpFwdRight(
  geometry: PerpRevGeometry = DEFAULT_PERP_REV_GEOMETRY,
): Scenario {
  const scenario = createPerpRevRight(geometry);
  return {
    ...scenario,
    id: 'perp-fwd-right',
    nameKey: 'scenarios.perp-fwd-right',
    entry: 'forward',
    guidance: forwardGuidance('hint.perpFwd.approach'),
    // The front outside corner needs the wide side of the six-metre aisle.
    startPose: { x: -6, y: geometry.aisleWidth - 1.05, theta: 0 },
    referenceScriptId: 'perp-fwd-right',
    target: { ...scenario.target, requiredHeading: -Math.PI / 2 },
  };
}
