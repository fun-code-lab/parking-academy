import { DEFAULT_VEHICLE_CONFIG } from '../../config';
import { corners, obbIntersects } from '../../math/obb';
import { pointInPolygon } from '../../math/polygon';
import { length, sub } from '../../math/vec2';
import { evaluateParking } from '../../parking';
import { carObb } from '../../vehicle/kinematics';
import { listScenarios } from '../catalog';
import { createAngFwdRight } from './angFwd';
import { createAngRevRight } from './angRev';
import { createParRevRight } from './parRev';
import { createPerpFwdRight } from './perpFwd';

describe('scenario templates', () => {
  for (const scenario of listScenarios()) {
    it(`${scenario.id}: start pose is collision-free and inside bounds`, () => {
      const car = carObb(scenario.startPose, DEFAULT_VEHICLE_CONFIG);
      for (const obstacle of scenario.obstacles) {
        expect(obbIntersects(car, obstacle), obstacle.id).toBe(false);
      }
      for (const point of corners(car)) {
        expect(point.x).toBeGreaterThan(scenario.bounds.minX);
        expect(point.x).toBeLessThan(scenario.bounds.maxX);
        expect(point.y).toBeGreaterThan(scenario.bounds.minY);
        expect(point.y).toBeLessThan(scenario.bounds.maxY);
      }
    });

    it(`${scenario.id}: target spot is bounded by parked cars and can contain the player`, () => {
      const polygon = scenario.target.polygon;
      const centre = polygon.reduce(
        (sum, point) => ({
          x: sum.x + point.x / polygon.length,
          y: sum.y + point.y / polygon.length,
        }),
        { x: 0, y: 0 },
      );
      const theta = scenario.target.requiredHeading;
      const offset =
        DEFAULT_VEHICLE_CONFIG.length / 2 - DEFAULT_VEHICLE_CONFIG.rearOverhang;
      const state = {
        pose: {
          x: centre.x - offset * Math.cos(theta),
          y: centre.y - offset * Math.sin(theta),
          theta,
        },
        v: 0,
        delta: 0,
        gear: scenario.startGear,
      };
      const body = carObb(state.pose, DEFAULT_VEHICLE_CONFIG);
      expect(evaluateParking(scenario, state, false).allOk).toBe(true);
      const cars = scenario.obstacles.filter(
        (obstacle) => obstacle.kind === 'car',
      );
      expect(cars).toHaveLength(2);
      const dividerAxis =
        scenario.manoeuvre === 'parallel'
          ? { x: Math.cos(theta), y: Math.sin(theta) }
          : { x: -Math.sin(theta), y: Math.cos(theta) };
      const offsets = cars.map(
        (car) =>
          (car.cx - centre.x) * dividerAxis.x +
          (car.cy - centre.y) * dividerAxis.y,
      );
      expect(Math.min(...offsets)).toBeLessThan(0);
      expect(Math.max(...offsets)).toBeGreaterThan(0);
      for (const obstacle of scenario.obstacles)
        expect(obbIntersects(body, obstacle), obstacle.id).toBe(false);
      for (const car of cars) {
        if (scenario.manoeuvre === 'parallel') {
          // The bumpers bound the exact six-metre gap, touching its end lines.
          expect(
            Math.min(...corners(car).map((corner) => Math.abs(corner.x))),
          ).toBeCloseTo(3);
        } else {
          for (const corner of corners(car)) {
            expect(pointInPolygon(corner, polygon)).toBe(false);
          }
        }
      }
      expect(JSON.parse(JSON.stringify(scenario))).toEqual(scenario);
      expect(new Set(scenario.obstacles.map((item) => item.id)).size).toBe(
        scenario.obstacles.length,
      );
    });
  }

  it('parallel target has a kerb edge matching the solid kerb face', () => {
    for (const scenario of listScenarios().filter(
      (item) => item.manoeuvre === 'parallel',
    )) {
      const edge = scenario.target.kerbEdge;
      expect(edge).toBeDefined();
      const kerb = scenario.obstacles.find((item) => item.kind === 'kerb');
      expect(kerb).toBeDefined();
      if (!edge || !kerb) throw new Error('Missing parallel kerb');
      expect(length(sub(edge.to, edge.from))).toBe(6);
      expect(Math.abs(edge.from.y - kerb.cy)).toBeCloseTo(kerb.halfW);
      expect(Math.abs(edge.from.y)).toBeCloseTo(2.4);
      // The parked cars leave room to the kerb; their places do not move.
      for (const car of scenario.obstacles.filter((item) =>
        item.id.startsWith('neighbour-'),
      )) {
        expect(Math.abs(car.cy)).toBeCloseTo(1.1);
        expect(Math.abs(edge.from.y - car.cy) - car.halfW).toBeCloseTo(0.4);
      }
    }
    const scenario = createParRevRight();
    const front = scenario.obstacles.find(
      (item) => item.id === 'neighbour-after',
    );
    if (!front) throw new Error('Missing front car');
    const player = carObb(scenario.startPose, DEFAULT_VEHICLE_CONFIG);
    expect(player.cx - player.halfL).toBeCloseTo(front.cx - front.halfL);
    expect(player.cy - player.halfW - (front.cy + front.halfW)).toBeCloseTo(
      0.3,
    );
  });

  it('perpendicular scenarios end the spot row with a kerb, not a wall', () => {
    const perpendicular = listScenarios().filter(
      (item) => item.manoeuvre === 'perpendicular',
    );
    expect(perpendicular).toHaveLength(4);
    for (const scenario of perpendicular) {
      // The back line of the spots is the end furthest from the aisle, which is
      // below the row on the right-hand variants and above it on the left.
      const ys = scenario.target.polygon.map((point) => point.y);
      const away = Math.sign(
        (Math.min(...ys) + Math.max(...ys)) / 2 - scenario.startPose.y,
      );
      const backY = away < 0 ? Math.min(...ys) : Math.max(...ys);
      const behind = scenario.obstacles.filter(
        (item) => away * (item.cy - backY) > 0,
      );
      expect(behind.map((item) => item.kind)).toEqual(['kerb']);
      const kerb = behind[0];
      if (!kerb) throw new Error('Missing perpendicular kerb');
      expect(kerb.cy - away * kerb.halfW).toBeCloseTo(backY);
      expect(kerb.halfL).toBeGreaterThanOrEqual(scenario.bounds.maxX);
      expect(
        scenario.obstacles.filter((item) => item.kind === 'wall'),
      ).toHaveLength(3);
    }
  });

  it('angled bays end at a kerb that a long overshoot collides with', () => {
    for (const scenario of listScenarios().filter(
      (item) => item.manoeuvre === 'angled',
    )) {
      const kerb = scenario.obstacles.find((item) => item.kind === 'kerb');
      if (!kerb) throw new Error('Missing angled kerb');
      const polygon = scenario.target.polygon;
      const theta = scenario.target.requiredHeading;
      const centre = {
        x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
        y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
      };
      // Rear axle position for a car centred in the bay, then pushed deeper.
      const into = scenario.entry === 'forward' ? 1 : -1;
      const hits = (deeper: number) =>
        obbIntersects(
          carObb(
            {
              x: centre.x + (into * deeper - 1.35) * Math.cos(theta),
              y: centre.y + (into * deeper - 1.35) * Math.sin(theta),
              theta,
            },
            DEFAULT_VEHICLE_CONFIG,
          ),
          kerb,
        );
      expect(hits(0)).toBe(false);
      expect(hits(1.5)).toBe(true);
    }
  });

  it('uses the default bay dimensions and entry headings', () => {
    for (const scenario of listScenarios().filter(
      (item) => item.side === 'right',
    )) {
      const edges = scenario.target.polygon
        .map((point, index, polygon) =>
          length(sub(polygon[(index + 1) % polygon.length] ?? point, point)),
        )
        .sort((a, b) => a - b);
      const expected =
        scenario.manoeuvre === 'parallel' ? [2.4, 2.4, 6, 6] : [2.5, 2.5, 5, 5];
      edges.forEach((value, index) => {
        expect(value).toBeCloseTo(expected[index] ?? 0);
      });
      expect(scenario.bounds.maxY).toBe(6);
      expect(scenario.startGear).toBe('D');
      if (scenario.manoeuvre !== 'parallel') {
        expect(Math.sign(Math.sin(scenario.target.requiredHeading))).toBe(
          scenario.entry === 'forward' ? -1 : 1,
        );
      }
      if (scenario.manoeuvre === 'angled')
        expect(Math.abs(scenario.target.requiredHeading)).toBe(Math.PI / 4);
    }
  });

  it('supports configurable geometry in each new template factory', () => {
    const geometry = { spotWidth: 3, spotDepth: 6, aisleWidth: 7 };
    for (const create of [
      createPerpFwdRight,
      createAngFwdRight,
      createAngRevRight,
    ]) {
      const scenario = create(geometry);
      expect(scenario.bounds.maxY).toBe(7);
      const polygon = scenario.target.polygon;
      const edgeLengths = polygon.map((point, index) =>
        length(sub(polygon[(index + 1) % polygon.length] ?? point, point)),
      );
      expect(Math.min(...edgeLengths)).toBeCloseTo(3);
      expect(Math.max(...edgeLengths)).toBeCloseTo(6);
    }
    const parallel = createParRevRight({
      spotLength: 7,
      spotWidth: 2.5,
      aisleWidth: 7,
    });
    expect(parallel.bounds.maxY).toBe(7);
    expect(parallel.target.kerbEdge).toEqual({
      from: { x: -3.5, y: -2.7 },
      to: { x: 3.5, y: -2.7 },
    });
  });
});
