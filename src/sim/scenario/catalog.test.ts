import { getScenario, listScenarios } from './catalog';
import { mirrorScenario } from './mirror';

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
