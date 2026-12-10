import { DEFAULT_VEHICLE_CONFIG } from './config';
import { getScenario, listScenarios } from './scenario/catalog';
import type { Obstacle } from './scenario/types';
import {
  DEFAULT_SENSOR_CONFIG,
  maxSensorLevel,
  readParkingSensors,
  SENSOR_ZONES,
  type SensorReading,
} from './sensors';

const { length, rearOverhang, width } = DEFAULT_VEHICLE_CONFIG;
const nose = length - rearOverhang;
const origin = { x: 0, y: 0, theta: 0 };

function box(
  id: string,
  cx: number,
  cy: number,
  halfL = 0.5,
  halfW = 0.5,
): Obstacle {
  return { id, kind: 'wall', cx, cy, halfL, halfW, theta: 0 };
}
function find(readings: SensorReading[], end: string, zone: string) {
  const reading = readings.find((r) => r.end === end && r.zone === zone);
  if (!reading) throw new Error(`${end} ${zone} missing`);
  return reading;
}

describe('readParkingSensors', () => {
  it('returns eight zones, all silent with nothing around', () => {
    const readings = readParkingSensors([], origin);
    expect(readings).toHaveLength(8);
    expect(readings.map((r) => r.zone)).toEqual([
      ...SENSOR_ZONES,
      ...SENSOR_ZONES,
    ]);
    expect(readings.every((r) => r.distance === null && r.level === 0)).toBe(
      true,
    );
  });

  it('measures the gap from the front bumper to an obstacle straight ahead', () => {
    // A wall 0.3 m ahead, across the whole width of the car.
    const wall = box('wall', nose + 0.3 + 0.1, 0, 0.1, 2);
    const readings = readParkingSensors([wall], origin);
    for (const zone of SENSOR_ZONES) {
      expect(find(readings, 'front', zone).distance).toBeCloseTo(0.3, 9);
      expect(find(readings, 'front', zone).level).toBe(3);
      expect(find(readings, 'rear', zone).level).toBe(0);
    }
  });

  it.each([
    [0.3, 3],
    [0.6, 2],
    [1.2, 1],
    [1.6, 0],
  ] as const)('a gap of %s m behind the car gives level %s', (gap, level) => {
    const wall = box('wall', -rearOverhang - gap - 0.1, 0, 0.1, 2);
    const readings = readParkingSensors([wall], origin);
    expect(maxSensorLevel(readings, 'rear')).toBe(level);
    expect(maxSensorLevel(readings, 'front')).toBe(0);
  });

  it('lights only the zone facing a narrow obstacle', () => {
    // A pole ahead of the front-right corner.
    const pole = box('pole', nose + 0.5, -width / 2, 0.1, 0.1);
    const readings = readParkingSensors([pole], origin);
    expect(find(readings, 'front', 'outerRight').level).toBeGreaterThan(0);
    for (const zone of ['outerLeft', 'innerLeft'] as const)
      expect(find(readings, 'front', zone).level).toBe(0);
  });

  it('outer zones see an obstacle beside the corner, inner zones do not', () => {
    // Just beside the left side, level with the front bumper.
    const post = box('post', nose - 0.1, width / 2 + 0.25, 0.1, 0.1);
    const readings = readParkingSensors([post], origin);
    expect(find(readings, 'front', 'outerLeft').distance).toBeCloseTo(0.15, 9);
    expect(find(readings, 'front', 'innerLeft').level).toBe(0);
    expect(find(readings, 'front', 'outerRight').level).toBe(0);
  });

  it('reports zero on contact', () => {
    const wall = box('wall', nose + 0.1, 0, 0.2, 2);
    expect(
      find(readParkingSensors([wall], origin), 'front', 'innerLeft').distance,
    ).toBe(0);
  });

  it('follows the car pose and heading', () => {
    // Car pointing north (+y) with a wall 0.6 m beyond its nose.
    const pose = { x: 10, y: 5, theta: Math.PI / 2 };
    const wall = box('wall', 10, 5 + nose + 0.6 + 0.1, 2, 0.1);
    const readings = readParkingSensors([wall], pose);
    expect(find(readings, 'front', 'innerRight').distance).toBeCloseTo(0.6, 9);
    expect(maxSensorLevel(readings, 'rear')).toBe(0);
  });

  it('left and right swap in mirrored scenarios', () => {
    const level = (r: SensorReading[], zone: string) =>
      find(r, 'rear', zone).level;
    // Reversed into the bay, but too close to the neighbour on the car's right.
    const a = readParkingSensors(getScenario('perp-rev-right').obstacles, {
      x: 0.6,
      y: -3.85,
      theta: Math.PI / 2,
    });
    const b = readParkingSensors(getScenario('perp-rev-left').obstacles, {
      x: 0.6,
      y: 3.85,
      theta: -Math.PI / 2,
    });
    expect(a.map((r) => r.distance)).not.toEqual(
      readParkingSensors(getScenario('perp-rev-right').obstacles, {
        x: 0,
        y: -3.85,
        theta: Math.PI / 2,
      }).map((r) => r.distance),
    );
    expect(level(a, 'outerRight')).toBeGreaterThan(level(a, 'outerLeft'));
    expect(level(b, 'outerLeft')).toBe(level(a, 'outerRight'));
    expect(level(b, 'outerRight')).toBe(level(a, 'outerLeft'));
  });

  it('every scenario start is readable and deterministic', () => {
    for (const scenario of listScenarios()) {
      const first = readParkingSensors(scenario.obstacles, scenario.startPose);
      expect(
        readParkingSensors(scenario.obstacles, scenario.startPose),
      ).toEqual(first);
      for (const reading of first)
        if (reading.distance !== null)
          expect(reading.distance).toBeLessThanOrEqual(
            DEFAULT_SENSOR_CONFIG.range +
              DEFAULT_SENSOR_CONFIG.sideBack +
              width,
          );
    }
  });
});
