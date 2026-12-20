import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import { corners, obbIntersects } from '../../math/obb';
import { pointInPolygon } from '../../math/polygon';
import { carObb } from '../../vehicle/kinematics';
import { listScenarios } from '../catalog';
import { createPerpRevRight } from './perpRev';

describe('perpendicular reverse template', () => {
  it('start pose does not overlap any obstacle', () => {
    for (const scenario of listScenarios().filter((item) =>
      item.id.startsWith('perp-rev-'),
    )) {
      const car = carObb(scenario.startPose, DEFAULT_VEHICLE_CONFIG);
      for (const obstacle of scenario.obstacles) {
        expect(obbIntersects(car, obstacle), obstacle.id).toBe(false);
      }
      for (const corner of corners(car)) {
        expect(corner.x).toBeGreaterThan(scenario.bounds.minX);
        expect(corner.x).toBeLessThan(scenario.bounds.maxX);
        expect(corner.y).toBeGreaterThan(scenario.bounds.minY);
        expect(corner.y).toBeLessThan(scenario.bounds.maxY);
      }
    }
  });

  it('target spot is between two parked cars', () => {
    for (const scenario of listScenarios().filter((item) =>
      item.id.startsWith('perp-rev-'),
    )) {
      const cars = scenario.obstacles.filter(
        (obstacle) => obstacle.kind === 'car',
      );
      expect(cars).toHaveLength(2);
      expect(cars.map((car) => car.cx)).toEqual([-2.5, 2.5]);
      for (const car of cars) {
        expect(Math.abs(car.cy)).toBe(2.5);
        for (const corner of corners(car)) {
          expect(pointInPolygon(corner, scenario.target.polygon)).toBe(false);
        }
      }
      expect(scenario.target.requiredHeading).toBe(
        scenario.side === 'right' ? Math.PI / 2 : -Math.PI / 2,
      );
    }
  });

  it('uses five default spaces and a six metre aisle closed by walls and a kerb', () => {
    const scenario = createPerpRevRight();
    expect(scenario.spots).toHaveLength(5);
    expect(scenario.target.polygon).toEqual([
      { x: -1.25, y: 0 },
      { x: -1.25, y: -5 },
      { x: 1.25, y: -5 },
      { x: 1.25, y: 0 },
    ]);
    expect(scenario.bounds.maxY).toBe(6);
    expect(
      scenario.obstacles.filter((obstacle) => obstacle.kind === 'wall'),
    ).toHaveLength(3);
    expect(
      scenario.obstacles.filter((obstacle) => obstacle.kind === 'kerb'),
    ).toHaveLength(1);
    expect(scenario.startPose).toEqual({ x: 1.5, y: 2.4, theta: 0 });
    expect(scenario.startGear).toBe('D');
    const custom = createPerpRevRight({
      spotWidth: 3,
      spotDepth: 6,
      aisleWidth: 7,
    });
    expect(custom.bounds.maxY).toBe(7);
    expect(custom.target.polygon[1]).toEqual({ x: -1.5, y: -6 });
    expect(custom.obstacles[0]?.cx).toBe(-3);
  });
});
