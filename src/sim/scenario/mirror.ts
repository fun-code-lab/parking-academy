import { mirrorGuidanceStep } from '../guidance';
import type { Vec2 } from '../math/vec2';
import type { InputFrame, Pose } from '../types';
import type { LineSegment, Scenario } from './types';

const flip = (value: number): number => (value === 0 ? 0 : -value);
const mirrorPoint = (point: Vec2): Vec2 => ({ x: point.x, y: flip(point.y) });
const mirrorLine = (line: LineSegment): LineSegment => ({
  from: mirrorPoint(line.from),
  to: mirrorPoint(line.to),
});

/** Side-qualified identifiers use a terminal -right or -left suffix. */
function mirrorId(id: string): string {
  if (id.endsWith('-right')) return `${id.slice(0, -6)}-left`;
  if (id.endsWith('-left')) return `${id.slice(0, -5)}-right`;
  return id;
}

export function mirrorPose(pose: Readonly<Pose>): Pose {
  return { x: pose.x, y: flip(pose.y), theta: flip(pose.theta) };
}

export function mirrorInput(input: Readonly<InputFrame>): InputFrame {
  return { ...input, left: input.right, right: input.left };
}

/** Reflect all world geometry across the x axis without changing the source. */
export function mirrorScenario(scenario: Scenario): Scenario {
  return {
    ...scenario,
    id: mirrorId(scenario.id),
    nameKey: mirrorId(scenario.nameKey),
    referenceScriptId: mirrorId(scenario.referenceScriptId),
    side: scenario.side === 'right' ? 'left' : 'right',
    bounds: {
      ...scenario.bounds,
      minY: flip(scenario.bounds.maxY),
      maxY: flip(scenario.bounds.minY),
    },
    startPose: mirrorPose(scenario.startPose),
    obstacles: scenario.obstacles.map((obstacle) => ({
      ...obstacle,
      cy: flip(obstacle.cy),
      theta: flip(obstacle.theta),
    })),
    spots: scenario.spots.map((spot) => ({
      ...spot,
      lines: spot.lines.map(mirrorLine),
    })),
    target: {
      polygon: scenario.target.polygon.map(mirrorPoint),
      requiredHeading: flip(scenario.target.requiredHeading),
      ...(scenario.target.kerbEdge
        ? { kerbEdge: mirrorLine(scenario.target.kerbEdge) }
        : {}),
    },
    guidance: scenario.guidance.map(mirrorGuidanceStep),
  };
}
