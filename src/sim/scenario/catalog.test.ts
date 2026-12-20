import { DEFAULT_VEHICLE_CONFIG } from '../config';
import { corners, obbIntersects } from '../math/obb';
import { carObb } from '../vehicle/kinematics';
import { CHALLENGE_GEOMETRY, getScenario, listScenarios } from './catalog';
import { mirrorScenario } from './mirror';
import type { Scenario } from './types';

const area = ({ bounds }: Scenario): number =>
  (bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY);

/** Free width from the open edge of the target spot to the far bound. */
function aisle(scenario: Scenario): number {
  const ys = scenario.target.polygon.map((point) => point.y);
  return scenario.side === 'right'
    ? scenario.bounds.maxY - Math.max(...ys)
    : Math.min(...ys) - scenario.bounds.minY;
}

const pairs = listScenarios().map((normal) => ({
  id: normal.id,
  normal,
  challenge: getScenario(normal.id, { challenge: true }),
}));

describe('scenario catalogue', () => {
  it('perp-rev-left is the mirror of perp-rev-right', () => {
    expect(getScenario('perp-rev-left')).toEqual(
      mirrorScenario(getScenario('perp-rev-right')),
    );
    expect(getScenario('perp-rev-left').nameKey).toBe(
      'scenarios.perp-rev-left',
    );
  });

  it('lists exactly the 10 ids of FR-9', () => {
    expect(listScenarios().map((scenario) => scenario.id)).toEqual([
      'perp-rev-right',
      'perp-rev-left',
      'perp-fwd-right',
      'perp-fwd-left',
      'par-rev-right',
      'par-rev-left',
      'ang-fwd-right',
      'ang-fwd-left',
      'ang-rev-right',
      'ang-rev-left',
    ]);
  });

  it('every left variant equals the mirror of its right template', () => {
    for (const right of listScenarios().filter(
      (item) => item.side === 'right',
    )) {
      const left = getScenario(right.id.replace('-right', '-left'));
      expect(left).toEqual(mirrorScenario(right));
      expect(mirrorScenario(left)).toEqual(right);
    }
  });

  it('rejects unknown ids and returns detached plain data', () => {
    expect(() => getScenario('missing')).toThrow('Unknown scenario: missing');
    const first = getScenario('perp-rev-right');
    const second = getScenario('perp-rev-right');
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(first).toEqual(second);
    expect(first.target.polygon).not.toBe(second.target.polygon);
    expect(first.obstacles[0]).not.toBe(second.obstacles[0]);
  });
});

describe('challenge scenario catalogue', () => {
  it('lists the same 10 ids with their own challenge reference scripts', () => {
    const challenge = listScenarios({ challenge: true });
    expect(challenge.map((scenario) => scenario.id)).toEqual(
      listScenarios().map((scenario) => scenario.id),
    );
    expect(challenge.map((scenario) => scenario.referenceScriptId)).toEqual(
      listScenarios().map((scenario) =>
        scenario.id.replace(/-(right|left)$/, '-challenge-$1'),
      ),
    );
    expect(getScenario('perp-rev-right', { challenge: false })).toEqual(
      getScenario('perp-rev-right'),
    );
    expect(() => getScenario('missing', { challenge: true })).toThrow(
      'Unknown scenario: missing',
    );
  });

  it.each(pairs)(
    'every challenge scenario keeps the target polygon and heading of its normal variant ($id)',
    ({ normal, challenge }) => {
      expect(challenge.target).toEqual(normal.target);
      expect(challenge.target.requiredHeading).toBe(
        normal.target.requiredHeading,
      );
      expect(challenge.spots).toEqual(normal.spots);
      for (const id of ['neighbour-before', 'neighbour-after']) {
        expect(challenge.obstacles.find((item) => item.id === id)).toEqual(
          normal.obstacles.find((item) => item.id === id),
        );
      }
      expect({ ...challenge, bounds: null, obstacles: null }).toEqual({
        ...normal,
        bounds: null,
        obstacles: null,
        startPose: challenge.startPose,
        referenceScriptId: challenge.referenceScriptId,
      });
      expect(JSON.parse(JSON.stringify(challenge))).toEqual(challenge);
    },
  );

  it.each(pairs)(
    'every challenge scenario has a smaller aisle and smaller bounds area than its normal variant ($id)',
    ({ normal, challenge }) => {
      expect(aisle(challenge)).toBeLessThan(aisle(normal));
      expect(aisle(challenge)).toBeCloseTo(
        CHALLENGE_GEOMETRY[challenge.manoeuvre].aisleWidth,
      );
      expect(area(challenge)).toBeLessThan(area(normal));
      // Acceptance criterion: at least 20 % less manoeuvring space.
      expect(area(challenge) / area(normal)).toBeLessThanOrEqual(0.8);
      const inside = (outer: Scenario, inner: Scenario) =>
        inner.bounds.minX >= outer.bounds.minX &&
        inner.bounds.maxX <= outer.bounds.maxX &&
        inner.bounds.minY >= outer.bounds.minY &&
        inner.bounds.maxY <= outer.bounds.maxY;
      expect(inside(normal, challenge)).toBe(true);
    },
  );

  it.each(pairs)(
    'the far side of the challenge aisle is closed by obstacles ($id)',
    ({ challenge }) => {
      const { bounds } = challenge;
      const far = challenge.side === 'right' ? 1 : -1;
      const farY = far > 0 ? bounds.maxY : bounds.minY;
      const closing = challenge.obstacles
        .filter(
          (item) =>
            item.theta === 0 &&
            Math.abs(item.cy - far * item.halfW - farY) < 1e-9,
        )
        .map((item) => [item.cx - item.halfL, item.cx + item.halfL] as const)
        .toSorted((a, b) => a[0] - b[0]);
      expect(closing.length).toBeGreaterThan(0);
      // No gap along the far side, ends included, is wide enough for a car.
      let reached = bounds.minX;
      for (const [from, to] of closing) {
        expect(from - reached).toBeLessThan(DEFAULT_VEHICLE_CONFIG.width);
        reached = Math.max(reached, to);
      }
      expect(bounds.maxX - reached).toBeLessThan(DEFAULT_VEHICLE_CONFIG.width);
      expect(new Set(challenge.obstacles.map((item) => item.id)).size).toBe(
        challenge.obstacles.length,
      );
    },
  );

  it.each(pairs)(
    'challenge start pose is collision-free and inside bounds ($id)',
    ({ challenge }) => {
      const car = carObb(challenge.startPose, DEFAULT_VEHICLE_CONFIG);
      for (const obstacle of challenge.obstacles) {
        expect(obbIntersects(car, obstacle), obstacle.id).toBe(false);
      }
      for (const point of corners(car)) {
        expect(point.x).toBeGreaterThan(challenge.bounds.minX);
        expect(point.x).toBeLessThan(challenge.bounds.maxX);
        expect(point.y).toBeGreaterThan(challenge.bounds.minY);
        expect(point.y).toBeLessThan(challenge.bounds.maxY);
      }
    },
  );
});
