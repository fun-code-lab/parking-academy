import { computeMetrics, detectKeyEvents } from './attempt/metrics';
import { AttemptRecorder, type AttemptRecord } from './attempt/recorder';
import { DEFAULT_VEHICLE_CONFIG } from './config';
import { diagnose } from './diagnosis';
import { degreesToRadians } from './math/angle';
import { getReferenceScript } from './reference/registry';
import { expandScript, runScript } from './reference/runner';
import type { ReferenceScript } from './reference/types';
import { getScenario, listScenarios } from './scenario/catalog';
import type { Scenario } from './scenario/types';
import type { VehicleState } from './types';
import { frontAxle } from './vehicle/kinematics';

function recordScript(
  scenario: Scenario,
  script: ReferenceScript,
): AttemptRecord {
  const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
  for (const frame of expandScript(script)) recorder.step(frame);
  return recorder.record;
}

function fixture(id = 'perp-rev-right') {
  const scenario = getScenario(id);
  const script = getReferenceScript(scenario.referenceScriptId);
  const reference = runScript(scenario, script);
  const attempt = recordScript(scenario, script);
  return { scenario, script, reference, attempt };
}

function mapStates(
  record: AttemptRecord,
  change: (state: VehicleState, tick: number) => VehicleState,
): AttemptRecord {
  return {
    ...record,
    trajectory: record.trajectory.map((point, tick) => {
      const state = change(structuredClone(point.state), tick);
      return {
        state,
        rear: { x: state.pose.x, y: state.pose.y },
        front: frontAxle(state.pose, record.config.vehicle.wheelbase),
      };
    }),
  };
}

describe('diagnosis', () => {
  it.each(listScenarios())(
    'reference attempt yields "clean manoeuvre": $id',
    (scenario) => {
      const { reference, attempt } = fixture(scenario.id);
      expect(diagnose(attempt, reference, scenario)).toEqual([
        { code: 'diag.clean', params: {} },
      ]);
    },
  );

  it.each(listScenarios({ challenge: true }))(
    'challenge reference attempts diagnose cleanly: $id',
    (scenario) => {
      const script = getReferenceScript(scenario.referenceScriptId);
      expect(script.id).toContain('-challenge-');
      const reference = runScript(scenario, script);
      const attempt = recordScript(scenario, script);
      expect(diagnose(attempt, reference, scenario)).toEqual([
        { code: 'diag.clean', params: {} },
      ]);
    },
  );

  it('turning 1 m late is reported as late by 1.0 m', () => {
    const { scenario, script, reference } = fixture();
    // Delay START_TURN with one metre of straight reverse travel, then stop.
    const delayed: ReferenceScript = {
      ...script,
      segments: script.segments.flatMap((segment) =>
        segment.event?.type === 'START_TURN'
          ? [
              { ticks: 84, input: { down: true } },
              { ticks: 30, input: { brake: true } },
              segment,
            ]
          : [segment],
      ),
    };
    const attempt = recordScript(scenario, delayed);
    expect(diagnose(attempt, reference, scenario)).toContainEqual(
      expect.objectContaining({
        code: 'diag.late',
        eventType: 'START_TURN',
        params: { distance: 1.0 },
      }),
    );
  });

  it('turning early is reported as early', () => {
    const { scenario, script, reference } = fixture();
    // Pass the reverse-turn marker by another metre before selecting R.
    const early: ReferenceScript = {
      ...script,
      segments: script.segments.map((segment, index) =>
        index === 0 ? { ...segment, ticks: segment.ticks + 36 } : segment,
      ),
    };
    expect(
      diagnose(recordScript(scenario, early), reference, scenario),
    ).toContainEqual(
      expect.objectContaining({
        code: 'diag.early',
        eventType: 'START_TURN',
        params: { distance: 1 },
      }),
    );
  });

  it('half lock reports insufficient steering', () => {
    const { scenario, script, reference } = fixture();
    const halfLock: ReferenceScript = {
      ...script,
      segments: script.segments.flatMap((segment) =>
        segment.event?.type === 'START_TURN'
          ? [
              { ...segment, ticks: 23 },
              { ticks: 22, input: { brake: true } },
            ]
          : [segment],
      ),
    };
    const attempt = recordScript(scenario, halfLock);
    expect(
      Math.max(
        ...attempt.trajectory.map((point) => Math.abs(point.state.delta)),
      ),
    ).toBeCloseTo(DEFAULT_VEHICLE_CONFIG.maxSteer / 2, 1);
    expect(diagnose(attempt, reference, scenario)).toContainEqual(
      expect.objectContaining({
        code: 'diag.insufficientSteer',
        eventType: 'START_TURN',
      }),
    );
  });

  it('parallel attempt without counter-steer reports it', () => {
    const { scenario, script, reference } = fixture('par-rev-right');
    const noCounterSteer: ReferenceScript = {
      ...script,
      segments: script.segments.map((segment) =>
        segment.event?.type === 'COUNTER_STEER'
          ? { ...segment, input: { brake: true } }
          : segment,
      ),
    };
    expect(
      diagnose(recordScript(scenario, noCounterSteer), reference, scenario),
    ).toContainEqual(
      expect.objectContaining({ code: 'diag.missing.counterSteer' }),
    );
  });

  it.each(['D', 'R'] as const)(
    'collision is reported first with obstacle and direction: %s',
    (gear) => {
      const { scenario, reference, attempt } = fixture();
      const diagnoses = diagnose(
        {
          ...attempt,
          events: [
            {
              type: 'COLLISION',
              tick: 23,
              obstacleId: 'neighbour-right',
              gear,
            },
          ],
        },
        reference,
        scenario,
      );
      expect(diagnoses[0]).toEqual({
        code:
          gear === 'D' ? 'diag.collision.forward' : 'diag.collision.reverse',
        params: { obstacle: 'neighbour-right' },
        tick: 23,
      });
    },
  );

  it('at most three items, with collision episodes first in recorded order', () => {
    const { scenario, reference, attempt } = fixture();
    const record = {
      ...attempt,
      events: [2, 10, 20, 50].map((tick) => ({
        type: 'COLLISION' as const,
        tick,
        obstacleId: `obstacle-${String(tick)}`,
        gear: 'R' as const,
      })),
    };
    const diagnoses = diagnose(record, reference, scenario);
    expect(diagnoses).toHaveLength(3);
    expect(diagnoses.map((item) => item.tick)).toEqual([2, 10, 20]);
  });

  it('matches only the same gear segment, even when the gear matches later', () => {
    const { scenario, reference, attempt } = fixture();
    const changed = mapStates(attempt, (state, tick) => ({
      ...state,
      gear: tick === 1 ? 'R' : state.gear,
    }));
    expect(detectKeyEvents(changed)[0]?.gearSegment).toBe(3);
    expect(
      diagnose(changed, reference, scenario).map((item) => item.code),
    ).toEqual(['diag.missing.startTurn', 'diag.missing.straighten']);
  });

  it('reports an absent straighten without matching the earlier parallel straighten twice', () => {
    const { scenario, reference, attempt } = fixture('par-rev-right');
    const lastStraighten = detectKeyEvents(attempt).at(-1);
    if (!lastStraighten) throw new Error('Missing fixture event');
    const truncated = {
      ...attempt,
      trajectory: attempt.trajectory.slice(0, lastStraighten.tick - 30),
    };
    const diagnoses = diagnose(truncated, reference, scenario);
    expect(diagnoses[0]).toMatchObject({
      code: 'diag.missing.straighten',
      referenceTick: lastStraighten.tick,
    });
    expect(
      diagnoses.filter((item) => item.code.startsWith('diag.missing')),
    ).toHaveLength(1);
  });

  it.each([-0.5, 0.5, -0.501, 0.501])(
    'applies the strict half-metre timing threshold before rounding: %s',
    (offset) => {
      const { scenario, reference, attempt } = fixture();
      const turn = detectKeyEvents(attempt)[0];
      if (!turn) throw new Error('Missing fixture event');
      const shifted = mapStates(attempt, (state, tick) =>
        tick === turn.tick
          ? { ...state, pose: { ...state.pose, x: state.pose.x - offset } }
          : state,
      );
      const diagnoses = diagnose(shifted, reference, scenario);
      const timing = diagnoses.filter(
        (item) => item.code === 'diag.early' || item.code === 'diag.late',
      );
      expect(timing).toHaveLength(Math.abs(offset) > 0.5 ? 1 : 0);
      if (Math.abs(offset) > 0.5)
        expect(timing[0]).toMatchObject({
          code: offset > 0 ? 'diag.late' : 'diag.early',
          params: { distance: 0.5 },
        });
    },
  );

  it('projects onto a rotated forward tangent, ignoring perpendicular displacement', () => {
    const { scenario, reference, attempt } = fixture('ang-fwd-right');
    const turn = detectKeyEvents(attempt).at(-1);
    if (!turn) throw new Error('Missing fixture event');
    for (const along of [0, 0.8]) {
      const shifted = mapStates(attempt, (state, tick) =>
        tick === turn.tick
          ? {
              ...state,
              pose: {
                ...state.pose,
                x:
                  state.pose.x +
                  along * Math.cos(turn.pose.theta) -
                  2 * Math.sin(turn.pose.theta),
                y:
                  state.pose.y +
                  along * Math.sin(turn.pose.theta) +
                  2 * Math.cos(turn.pose.theta),
              },
            }
          : state,
      );
      const diagnoses = diagnose(shifted, reference, scenario);
      expect(diagnoses[0]?.code).toBe(along ? 'diag.late' : 'diag.clean');
      if (along) expect(diagnoses[0]?.params).toEqual({ distance: 0.8 });
    }
  });

  it.each([0.699, 0.7])(
    'uses a strict 70 percent per-turn steering threshold: %s',
    (ratio) => {
      const { scenario, reference, attempt } = fixture('par-rev-right');
      // Keep event poses fixed to isolate steering amplitude; the later turn is full lock.
      const reduced = mapStates(attempt, (state) => ({
        ...state,
        delta: state.delta < 0 ? state.delta * ratio : state.delta,
      }));
      const diagnoses = diagnose(reduced, reference, scenario);
      expect(
        diagnoses.some((item) => item.code === 'diag.insufficientSteer'),
      ).toBe(ratio < 0.7);
    },
  );

  it('orders missing events, timing, insufficient steering, then final positioning', () => {
    const { scenario, reference, attempt } = fixture();
    const changed = mapStates(attempt, (state) => ({
      ...state,
      delta: state.delta / 2,
      pose: { ...state.pose, x: state.pose.x - 1 },
    }));
    const turn = detectKeyEvents(changed)[0];
    if (!turn) throw new Error('Missing fixture event');
    const truncated = {
      ...changed,
      trajectory: changed.trajectory.slice(0, turn.tick + 80),
    };
    expect(
      diagnose(truncated, reference, scenario).map((item) => item.code),
    ).toEqual([
      'diag.missing.straighten',
      'diag.late',
      'diag.insufficientSteer',
    ]);
  });

  it.each([
    [0.25, 3, []],
    [0.251, 3.01, ['diag.position.lateral', 'diag.position.heading']],
  ] as const)(
    'checks final positioning thresholds: %s m, %s degrees',
    (offset, angle, codes) => {
      const { scenario, reference, attempt } = fixture();
      const centre = scenario.target.polygon.reduce(
        (sum, p) => ({ x: sum.x + p.x / 4, y: sum.y + p.y / 4 }),
        { x: 0, y: 0 },
      );
      const heading = scenario.target.requiredHeading;
      const theta = heading + degreesToRadians(angle);
      const bodyShift =
        DEFAULT_VEHICLE_CONFIG.length / 2 - DEFAULT_VEHICLE_CONFIG.rearOverhang;
      const changed = mapStates(attempt, (state, tick) =>
        tick === attempt.trajectory.length - 1
          ? {
              ...state,
              pose: {
                x:
                  centre.x -
                  offset * Math.sin(heading) -
                  bodyShift * Math.cos(theta),
                y:
                  centre.y +
                  offset * Math.cos(heading) -
                  bodyShift * Math.sin(theta),
                theta,
              },
            }
          : state,
      );
      expect(computeMetrics(changed).lateralOffset).toBeCloseTo(offset, 12);
      expect(
        diagnose(changed, reference, scenario)
          .filter((item) => item.code !== 'diag.clean')
          .map((item) => item.code),
      ).toEqual(codes);
    },
  );

  it('uses the supplied scenario target and leaves every input unchanged', () => {
    const { scenario, reference, attempt } = fixture();
    const moved = {
      ...scenario,
      target: {
        ...scenario.target,
        polygon: scenario.target.polygon.map((point) => ({
          ...point,
          x: point.x + 1,
        })),
      },
    };
    const before = structuredClone({ attempt, reference, moved });
    const result = diagnose(attempt, reference, moved);
    expect(result[0]?.code).toBe('diag.position.lateral');
    expect(diagnose(attempt, reference, moved)).toEqual(result);
    expect({ attempt, reference, moved }).toEqual(before);
  });
});
