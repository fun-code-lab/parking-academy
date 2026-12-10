import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from './config';
import { Simulation, TICK_DT, type StepResult } from './simulation';
import type { InputFrame, VehicleState } from './types';

const config = {
  vehicle: DEFAULT_VEHICLE_CONFIG,
  physics: DEFAULT_PHYSICS_CONFIG,
};
const initial: VehicleState = {
  pose: { x: 2, y: -3, theta: 0.4 },
  v: 0,
  delta: 0,
  gear: 'D',
};
const idle: InputFrame = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};

it('reverse + left for 2 s produces the expected pose', () => {
  const start = { ...initial, delta: config.vehicle.maxSteer };
  const sim = new Simulation(config, start, { centerAllowed: false });
  let distance = 0;
  for (let tick = 1; tick <= 120; tick++) {
    sim.step({ ...idle, down: true, left: true });
    // Independent speed ramp, then one closed-form arc over the total distance.
    distance -=
      Math.min(
        config.physics.acceleration * tick * TICK_DT,
        config.physics.maxSpeedR,
      ) * TICK_DT;
  }
  const radius = config.vehicle.wheelbase / Math.tan(start.delta);
  const theta = start.pose.theta + distance / radius;
  expect(sim.state.pose.x).toBeCloseTo(
    start.pose.x + radius * (Math.sin(theta) - Math.sin(start.pose.theta)),
    11,
  );
  expect(sim.state.pose.y).toBeCloseTo(
    start.pose.y - radius * (Math.cos(theta) - Math.cos(start.pose.theta)),
    11,
  );
  expect(sim.state.pose.theta).toBeCloseTo(theta, 11);
  expect(sim.state.v).toBe(-config.physics.maxSpeedR);
  expect(sim.state.gear).toBe('R');
  expect(sim.tick).toBe(120);
});

it('gear change emits one GEAR_CHANGED event with tick', () => {
  const sim = new Simulation(config, initial, { centerAllowed: false });
  sim.step({ ...idle, up: true });
  expect(sim.step({ ...idle, down: true }).events).toEqual([]);
  expect(sim.state.v).toBe(0);
  expect(sim.step({ ...idle, down: true }).events).toEqual([
    { type: 'GEAR_CHANGED', tick: 3, gear: 'R' },
  ]);
  for (let tick = 0; tick < 30; tick++) {
    expect(sim.step({ ...idle, down: true }).events).toEqual([]);
  }
});

it('determinism: same 600-frame random input sequence gives bit-identical states twice', () => {
  let seed = 0x12345678;
  const next = (): boolean => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed & 0x80000000) !== 0;
  };
  const frames = Array.from({ length: 600 }, (): InputFrame => ({
    up: next(),
    down: next(),
    left: next(),
    right: next(),
    brake: next(),
    center: next(),
  }));
  const run = (): StepResult[] => {
    const sim = new Simulation(config, initial, { centerAllowed: true });
    return frames.map((frame) => sim.step(frame));
  };
  const first = run();
  const second = run();
  expect(first).toHaveLength(600);
  expect(first.some((result) => result.state.v !== 0)).toBe(true);
  expect(first.some((result) => result.events.length > 0)).toBe(true);
  expect(first).toStrictEqual(second);
});

it('reset restores the initial state and tick 0', () => {
  const sim = new Simulation(config, initial, { centerAllowed: true });
  const frames = Array.from({ length: 120 }, () => ({
    ...idle,
    down: true,
    left: true,
  }));
  const before = frames.map((frame) => sim.step(frame));
  sim.reset(initial);
  expect(sim.state).toStrictEqual(initial);
  expect(sim.tick).toBe(0);
  expect(frames.map((frame) => sim.step(frame))).toStrictEqual(before);
  const replacement: VehicleState = { ...initial, v: -0.5, gear: 'R' };
  sim.reset(replacement);
  expect(sim.state).toStrictEqual(replacement);
  expect(sim.tick).toBe(0);
});

it('integrates with the newly updated speed and steer on the first fixed tick', () => {
  const sim = new Simulation(config, initial, { centerAllowed: false });
  const result = sim.step({ ...idle, up: true, left: true });
  const v = config.physics.acceleration / 60;
  const delta =
    ((2 * config.vehicle.maxSteer) / config.vehicle.fullLockSeconds) * TICK_DT;
  const radius = config.vehicle.wheelbase / Math.tan(delta);
  const theta = initial.pose.theta + v / 60 / radius;
  expect(TICK_DT).toBe(1 / 60);
  expect(result.state.v).toBe(v);
  expect(result.state.delta).toBe(delta);
  expect(result.state.pose.theta).toBeCloseTo(theta, 14);
  expect(result.state.pose.x).toBeCloseTo(
    initial.pose.x + radius * (Math.sin(theta) - Math.sin(initial.pose.theta)),
    10,
  );
  expect(result.state.pose.y).toBeCloseTo(
    initial.pose.y - radius * (Math.cos(theta) - Math.cos(initial.pose.theta)),
    10,
  );
});

it('forwards the guided centring option', () => {
  for (const centerAllowed of [false, true]) {
    const start = { ...initial, delta: config.vehicle.maxSteer };
    const sim = new Simulation(config, start, { centerAllowed });
    sim.step({ ...idle, center: true });
    if (centerAllowed) expect(sim.state.delta).toBeLessThan(start.delta);
    else expect(sim.state.delta).toBe(start.delta);
  }
});

it('isolates initial, reset and returned snapshots from simulation state', () => {
  const start = { ...initial, pose: { ...initial.pose } };
  const sim = new Simulation(config, start, { centerAllowed: false });
  start.pose.x = 999;
  expect(sim.state).toStrictEqual(initial);
  const snapshot = sim.state;
  snapshot.pose.y = 999;
  snapshot.gear = 'R';
  const result = sim.step(idle);
  result.state.pose.x = 999;
  result.state.delta = 999;
  expect(sim.state).toStrictEqual(initial);
  sim.reset(start);
  start.pose.x = 1000;
  expect(sim.state.pose.x).toBe(999);
});
