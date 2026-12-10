import { expect, test, vi } from 'vitest';
import { GameLoop } from './loop';
import { Session } from './session';
import type { Action } from './input';
const empty = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};
function setup() {
  const session = new Session();
  const input = {
    sample: vi.fn(() => empty),
    consumeActions: vi.fn((): Action[] => []),
  };
  const render = vi.fn();
  const loop = new GameLoop(session, input, render);
  return { session, input, render, loop };
}
test('accumulator runs floor(elapsed / dt) ticks, capped at 5', () => {
  const { loop, session, input } = setup();
  loop.frame(0);
  loop.frame(40);
  expect(session.simulation.tick).toBe(2);
  loop.frame(50);
  expect(session.simulation.tick).toBe(3);
  loop.frame(1050);
  expect(session.simulation.tick).toBe(8);
  loop.frame(1050);
  expect(session.simulation.tick).toBe(8);
  expect(input.sample).toHaveBeenCalledTimes(8);
});
test('paused session does not step', () => {
  const { loop, session, input, render } = setup();
  loop.frame(0);
  session.togglePause();
  loop.frame(1000);
  loop.stepTicks(60);
  expect(session.simulation.tick).toBe(0);
  expect(input.sample).not.toHaveBeenCalled();
  expect(render).toHaveBeenCalledTimes(3);
  input.consumeActions.mockReturnValueOnce(['pause']);
  loop.frame(2000);
  expect(session.simulation.tick).toBe(0);
  loop.frame(2050);
  expect(session.simulation.tick).toBe(3);
});
test('manual clock renders without automatic ticks and returns without catch-up', () => {
  const { loop, session, render } = setup();
  loop.setManualClock(true);
  loop.frame(0);
  loop.frame(1000);
  expect(session.simulation.tick).toBe(0);
  expect(render).toHaveBeenCalledTimes(2);
  loop.stepTicks(120);
  expect(session.simulation.tick).toBe(120);
  loop.setManualClock(false);
  loop.frame(5000);
  expect(session.simulation.tick).toBe(120);
  loop.frame(5050);
  expect(session.simulation.tick).toBe(123);
});
test('restart action resets the attempt without applying stale frame time', () => {
  const { loop, session, input } = setup();
  loop.stepTicks(60);
  input.consumeActions.mockReturnValueOnce(['restart']);
  loop.frame(5000);
  expect(session.simulation.tick).toBe(0);
  expect(session.paused).toBe(false);
});
