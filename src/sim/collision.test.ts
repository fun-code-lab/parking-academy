import { CollisionWorld, CONTACT_MARGIN } from './collision';
import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from './config';
import { obbIntersects, type Obb } from './math/obb';
import { createPerpRevRight } from './scenario/templates/perpRev';
import type { Obstacle } from './scenario/types';
import { Simulation, type SimEvent } from './simulation';
import type { InputFrame, VehicleState } from './types';
import { carObb } from './vehicle/kinematics';

const config = {
  vehicle: DEFAULT_VEHICLE_CONFIG,
  physics: DEFAULT_PHYSICS_CONFIG,
};
const idle: InputFrame = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};
const forward = { ...idle, up: true };
const reverse = { ...idle, down: true };
const initial: VehicleState = {
  pose: { x: 0, y: 0, theta: 0 },
  v: config.physics.maxSpeedD,
  delta: 0,
  gear: 'D',
};
// Front bumper at 3.45 m; a maximum-speed tick hits across a 2 cm gap.
const parkedCar: Obstacle = {
  id: 'parked-car',
  kind: 'car',
  cx: 5.57,
  cy: 0,
  halfL: 2.1,
  halfW: 0.9,
  theta: 0,
};
const makeSim = (obstacles = [parkedCar], start = initial): Simulation =>
  new Simulation(config, start, { centerAllowed: true, obstacles });
const collisions = (events: readonly SimEvent[]): readonly SimEvent[] =>
  events.filter((event) => event.type === 'COLLISION');

it('driving into a parked car stops at the previous pose', () => {
  const sim = makeSim();
  expect(sim.inContact).toBe(false);
  const result = sim.step(forward);
  expect(result.state.pose).toEqual(initial.pose);
  expect(result.state.v).toBe(0);
  expect(result.inContact).toBe(true);
  expect(sim.inContact).toBe(true);
  expect(result.events).toEqual([
    { type: 'COLLISION', obstacleId: parkedCar.id, gear: 'D', tick: 1 },
  ]);
  expect(obbIntersects(carObb(sim.state.pose, config.vehicle), parkedCar)).toBe(
    false,
  );
});

it('pushing against the car for 60 ticks counts one collision', () => {
  const sim = makeSim();
  const events = [];
  for (let tick = 0; tick < 60; tick++) {
    events.push(...collisions(sim.step(forward).events));
    expect(sim.inContact).toBe(true);
    expect(
      obbIntersects(carObb(sim.state.pose, config.vehicle), parkedCar),
    ).toBe(false);
  }
  expect(events).toHaveLength(1);
  expect(sim.state.v).toBe(0);
});

it('separating and hitting again counts two', () => {
  const sim = makeSim();
  const events = [...collisions(sim.step(forward).events)];
  for (let tick = 0; tick < 60; tick++)
    events.push(...collisions(sim.step(reverse).events));
  expect(sim.inContact).toBe(false);
  for (let tick = 0; tick < 180; tick++)
    events.push(...collisions(sim.step(forward).events));
  expect(events).toHaveLength(2);
  expect(sim.inContact).toBe(true);
});

it('can reverse away after a collision', () => {
  const sim = makeSim();
  sim.step(forward);
  const result = sim.step(reverse);
  expect(result.state.pose.x).toBeLessThan(initial.pose.x);
  expect(result.state.v).toBeLessThan(0);
  expect(result.state.gear).toBe('R');
  expect(result.events).toEqual([{ type: 'GEAR_CHANGED', tick: 2, gear: 'R' }]);
  expect(result.inContact).toBe(false);
});

it('rotated contact (corner) is detected', () => {
  const pole: Obstacle = {
    id: 'corner-pole',
    kind: 'pole',
    cx: 3.51,
    cy: 0.9,
    halfL: 0.03,
    halfW: 0.03,
    theta: Math.PI / 4,
  };
  const sim = makeSim([pole]);
  const box = carObb(initial.pose, config.vehicle);
  const world = new CollisionWorld([pole]);
  expect(world.firstHit(box)).toBeUndefined();
  expect(world.firstHit({ ...box, cx: box.cx + 0.027 })).toEqual(pole);
  expect(collisions(sim.step(forward).events)).toHaveLength(1);
  expect(sim.state.pose).toEqual(initial.pose);
});

it('the car never overlaps an obstacle during a 1000-tick random drive', () => {
  const scenario = createPerpRevRight();
  const start = { ...initial, pose: scenario.startPose, v: 0 };
  let seed = 0x12345678;
  const next = (): boolean => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed & 0x80000000) !== 0;
  };
  let input = forward;
  const frames = Array.from({ length: 1000 }, (_, tick) => {
    // Sustained controls exercise actual movement and impacts, not just jitter.
    if (tick >= 300 && tick % 50 === 0) {
      const up = next();
      input = {
        ...idle,
        up,
        down: !up,
        left: next(),
        right: next(),
        center: next(),
      };
    }
    return input;
  });
  const run = () => {
    const sim = makeSim([...scenario.obstacles], start);
    return frames.map((frame) => {
      const result = sim.step(frame);
      const box = carObb(result.state.pose, config.vehicle);
      for (const obstacle of scenario.obstacles)
        expect(obbIntersects(box, obstacle)).toBe(false);
      expect(result.state.pose.x).toBeGreaterThan(scenario.bounds.minX);
      expect(result.state.pose.x).toBeLessThan(scenario.bounds.maxX);
      expect(result.state.pose.y).toBeGreaterThan(scenario.bounds.minY);
      expect(result.state.pose.y).toBeLessThan(scenario.bounds.maxY);
      return result;
    });
  };
  const first = run();
  expect(first.some((result) => collisions(result.events).length > 0)).toBe(
    true,
  );
  expect(first.some((result) => result.state.v > 0)).toBe(true);
  expect(first.some((result) => result.state.v < 0)).toBe(true);
  expect(run()).toStrictEqual(first);
});

it('keeps steering responsive while blocked', () => {
  const sim = makeSim();
  const result = sim.step({ ...forward, left: true });
  expect(result.state.pose).toEqual(initial.pose);
  expect(result.state.v).toBe(0);
  expect(result.state.delta).toBeGreaterThan(0);
  expect(result.inContact).toBe(true);
});

it('keeps contact inside the 1 cm margin and releases after moving beyond it', () => {
  const nearCar = { ...parkedCar, cx: parkedCar.cx - 0.015 };
  const sim = makeSim([nearCar]);
  sim.step(forward);
  const first = sim.step(reverse);
  expect(first.inContact).toBe(true);
  for (let tick = 0; tick < 20 && sim.inContact; tick++) sim.step(reverse);
  expect(sim.inContact).toBe(false);
  const box = carObb(sim.state.pose, config.vehicle);
  expect(
    obbIntersects(
      {
        ...box,
        halfL: box.halfL + CONTACT_MARGIN,
        halfW: box.halfW + CONTACT_MARGIN,
      },
      nearCar,
    ),
  ).toBe(false);
});

it('idle ticks do not end a contact episode across the rollback gap', () => {
  const sim = makeSim();
  sim.step(forward);
  for (let tick = 0; tick < 60; tick++) {
    expect(sim.step(idle).events).toEqual([]);
    expect(sim.inContact).toBe(true);
  }
  const events = Array.from(
    { length: 60 },
    () => sim.step(forward).events,
  ).flat();
  expect(collisions(events)).toEqual([]);
});

it('records reverse impacts with R and allows driving forward away', () => {
  const behind = { ...parkedCar, cx: -2.87 };
  const start: VehicleState = {
    ...initial,
    v: -config.physics.maxSpeedR,
    gear: 'R',
  };
  // Reverse tick is shorter than 2 cm; use a 1 cm initial gap.
  behind.cx += 0.01;
  const sim = makeSim([behind], start);
  expect(sim.step(reverse).events).toEqual([
    { type: 'COLLISION', obstacleId: behind.id, gear: 'R', tick: 1 },
  ]);
  expect(sim.state.pose).toEqual(start.pose);
  expect(sim.state.v).toBe(0);
  expect(sim.step(forward).state.pose.x).toBeGreaterThan(start.pose.x);
});

it('tracks simultaneous contacts per obstacle in scenario order', () => {
  const upper = { ...parkedCar, id: 'upper', cy: 1 };
  const lower = { ...parkedCar, id: 'lower', cy: -1 };
  const sim = makeSim([upper, lower]);
  const world = new CollisionWorld([upper, lower]);
  const box = carObb({ ...initial.pose, x: 0.03 }, config.vehicle);
  expect(world.firstHit(box)?.id).toBe('upper');
  expect(world.hits(box).map((hit) => hit.id)).toEqual(['upper', 'lower']);
  const events = Array.from(
    { length: 60 },
    () => sim.step(forward).events,
  ).flat();
  expect(collisions(events)).toEqual([
    { type: 'COLLISION', obstacleId: 'upper', gear: 'D', tick: 1 },
    { type: 'COLLISION', obstacleId: 'lower', gear: 'D', tick: 1 },
  ]);
  for (let tick = 0; tick < 60; tick++) sim.step(reverse);
  expect(sim.inContact).toBe(false);
});

it('reset clears episodes and reproduces the same collision event', () => {
  const sim = makeSim();
  const first = sim.step(forward);
  sim.reset(initial);
  expect(sim.inContact).toBe(false);
  expect(sim.tick).toBe(0);
  expect(sim.step(forward)).toStrictEqual(first);
});

it.each(['car', 'kerb', 'wall', 'pole'] as const)(
  'uses SAT for %s obstacles',
  (kind) => {
    const obstacle = { ...parkedCar, kind };
    const world = new CollisionWorld([obstacle]);
    expect(
      world.firstHit(carObb(initial.pose, config.vehicle)),
    ).toBeUndefined();
    expect(
      world.firstHit(carObb({ ...initial.pose, x: 0.03 }, config.vehicle)),
    ).toEqual(obstacle);
  },
);

it('broad phase preserves SAT results for rotated boxes and exact corner contact', () => {
  const obstacle: Obstacle = { ...parkedCar, cx: 0, cy: 0, halfL: 1, halfW: 1 };
  const world = new CollisionWorld([obstacle]);
  const corner: Obb = { ...obstacle, id: 'probe', cx: 2, cy: 2 };
  expect(world.firstHit(corner)).toEqual(obstacle);
  for (let i = 0; i < 100; i++) {
    const box = {
      ...corner,
      cx: (i % 10) - 5,
      cy: Math.floor(i / 10) - 5,
      theta: i * 0.17,
    };
    expect(world.firstHit(box) !== undefined).toBe(
      obbIntersects(box, obstacle),
    );
  }
});

it('snapshots obstacles so caller mutations cannot change the world or simulation', () => {
  const obstacle = { ...parkedCar };
  const obstacles = [obstacle];
  const world = new CollisionWorld(obstacles);
  const sim = makeSim(obstacles);
  obstacle.cx = 100;
  obstacles.length = 0;
  const hit = world.firstHit(
    carObb({ ...initial.pose, x: 0.03 }, config.vehicle),
  );
  expect(hit).toEqual(parkedCar);
  expect(Object.isFrozen(hit)).toBe(true);
  expect(collisions(sim.step(forward).events)).toHaveLength(1);
});

it('painted spot and target lines do not collide', () => {
  const scenario = createPerpRevRight();
  const sim = makeSim([...scenario.obstacles], {
    ...initial,
    pose: { x: 0, y: 3.5, theta: -Math.PI / 2 },
    v: 0,
  });
  for (let tick = 0; tick < 100; tick++) {
    expect(collisions(sim.step(forward).events)).toEqual([]);
    expect(sim.inContact).toBe(false);
  }
  expect(sim.state.pose.y).toBeLessThan(3);
  const box = carObb(sim.state.pose, config.vehicle);
  expect(box.cy - box.halfL).toBeLessThan(0);
});
