import type { InputFrame } from '../types';
import { getScenario, listScenarios } from './catalog';
import { mirrorInput, mirrorPose, mirrorScenario } from './mirror';
import { createPerpRevRight } from './templates/perpRev';
import type { Scenario } from './types';

const input: InputFrame = {
  up: true,
  down: false,
  left: true,
  right: false,
  brake: true,
  center: true,
};

describe('mirror', () => {
  it('mirroring twice is identity', () => {
    const scenario: Scenario = {
      ...createPerpRevRight(),
      referenceScriptId: 'reference-perp-rev-right',
      target: {
        polygon: [
          { x: 1, y: -2 },
          { x: 3, y: -4 },
          { x: 5, y: -6 },
        ],
        requiredHeading: 0.7,
        kerbEdge: { from: { x: 1, y: -2 }, to: { x: 3, y: -4 } },
      },
      obstacles: [
        {
          id: 'rotated',
          kind: 'pole',
          cx: 2,
          cy: -3,
          halfL: 1,
          halfW: 0.5,
          theta: 0.3,
        },
      ],
    };
    const original = JSON.stringify(scenario);
    const mirrored = mirrorScenario(scenario);
    expect(mirrorScenario(mirrored)).toEqual(scenario);
    expect(mirrorPose(mirrorPose(scenario.startPose))).toEqual(
      scenario.startPose,
    );
    expect(mirrorInput(mirrorInput(input))).toEqual(input);
    expect(JSON.stringify(scenario)).toBe(original);
    expect(mirrored.bounds).toEqual({ minX: -10, maxX: 10, minY: -6, maxY: 5 });
    expect(mirrored.obstacles[0]).toEqual({
      ...scenario.obstacles[0],
      cy: 3,
      theta: -0.3,
    });
    expect(mirrored.target.kerbEdge).toEqual({
      from: { x: 1, y: 2 },
      to: { x: 3, y: 4 },
    });
    expect(mirrored.target.polygon).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 6 },
    ]);
    expect(mirrored.target.requiredHeading).toBe(-0.7);
    expect(mirrored.spots[0]?.lines[0]).toEqual({
      from: { x: -6.25, y: 0 },
      to: { x: -6.25, y: 5 },
    });
    expect(mirrored.referenceScriptId).toBe('reference-perp-rev-left');
  });

  it('mirrored pose flips y and heading', () => {
    expect(mirrorPose({ x: 2, y: -3, theta: 0.8 })).toEqual({
      x: 2,
      y: 3,
      theta: -0.8,
    });
    expect(mirrorPose({ x: 0, y: 0, theta: 0 })).toEqual({
      x: 0,
      y: 0,
      theta: 0,
    });
  });

  it('mirrored input swaps left and right', () => {
    for (const left of [false, true]) {
      for (const right of [false, true]) {
        expect(mirrorInput({ ...input, left, right })).toEqual({
          ...input,
          left: right,
          right: left,
        });
      }
    }
  });

  it('left challenge variants mirror the right ones', () => {
    const rights = listScenarios({ challenge: true }).filter(
      (item) => item.side === 'right',
    );
    expect(rights).toHaveLength(5);
    for (const right of rights) {
      const left = getScenario(right.id.replace(/-right$/, '-left'), {
        challenge: true,
      });
      expect(left).toEqual(mirrorScenario(right));
      expect(mirrorScenario(left)).toEqual(right);
      expect(left.referenceScriptId).toBe(
        right.referenceScriptId.replace(/-right$/, '-left'),
      );
      expect(left.bounds).toEqual({
        ...right.bounds,
        minY: -right.bounds.maxY,
        maxY: -right.bounds.minY,
      });
    }
  });
});
