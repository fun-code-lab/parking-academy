// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { TICK_DT } from '../sim/simulation';
import { t, setLanguage } from '../i18n/i18n';
import { listScenarios } from '../sim/scenario/catalog';
import { createContextMock } from '../render2d/contextMock';
import { createDemo } from './demo';
import { createRouter } from './router';
import { Session } from '../game/session';
import { Persistence } from '../game/persistence';
import { KeyboardInput } from '../game/input';

afterEach(() => {
  vi.useRealTimers();
  setLanguage('es');
  document.body.replaceChildren();
});
it('shows each key-event caption when reached', () => {
  vi.useFakeTimers();
  for (const scenario of listScenarios()) {
    const demo = createDemo(scenario.id, () => undefined);
    document.body.append(demo.element);
    const caption = demo.element.querySelector('[data-demo-caption]');
    for (const event of demo.reference.events) {
      while (demo.playback.tick < event.tick) vi.advanceTimersByTime(1);
      expect(caption?.textContent).toBe(t(event.captionKey));
    }
    demo.dispose();
    demo.element.remove();
  }
});
it('controls pause, restart, speed and seek, translates live and cleans up timers', () => {
  vi.useFakeTimers();
  setLanguage('en');
  const back = vi.fn();
  const demo = createDemo('par-rev-left', back);
  const buttons = demo.element.querySelectorAll('button');
  vi.advanceTimersByTime(1000);
  expect(demo.playback.tick).toBeGreaterThan(50);
  buttons[0]?.click();
  const paused = demo.playback.tick;
  vi.advanceTimersByTime(1000);
  expect(demo.playback.tick).toBe(paused);
  const speed = demo.element.querySelector('select');
  if (!speed) throw new Error('Missing speed');
  speed.value = '2';
  speed.dispatchEvent(new Event('change'));
  buttons[1]?.click();
  vi.advanceTimersByTime(1000);
  expect(demo.playback.tick).toBeGreaterThan(110);
  const seek = demo.element.querySelector('input');
  if (!seek) throw new Error('Missing seek');
  seek.value = '10';
  seek.dispatchEvent(new Event('input'));
  expect(demo.playback.tick).toBe(10);
  buttons[0]?.click();
  setLanguage('es');
  expect(demo.element.textContent).toContain(t('demo.front'));
  expect(demo.playback.tick).toBe(10);
  expect(
    demo.element
      .querySelectorAll('[data-demo-legend] span')[0]
      ?.getAttribute('style'),
  ).not.toBe(
    demo.element
      .querySelectorAll('[data-demo-legend] span')[1]
      ?.getAttribute('style'),
  );
  buttons[2]?.click();
  expect(back).toHaveBeenCalledOnce();
  demo.dispose();
  vi.advanceTimersByTime(1000);
  expect(demo.playback.tick).toBe(10);
});
it('renders the sought reference state with accumulated axle paths and markers', () => {
  const demo = createDemo('perp-rev-right', () => undefined);
  demo.playback.seek(300);
  const { ctx, recording } = createContextMock();
  demo.render(ctx);
  for (const point of demo.reference.trajectory.slice(1, 301)) {
    expect(recording.lineTo).toHaveBeenCalledWith(point.front.x, point.front.y);
    expect(recording.lineTo).toHaveBeenCalledWith(point.rear.x, point.rear.y);
  }
  for (const event of demo.reference.events.filter(
    (event) => event.tick <= 300,
  ))
    expect(recording.moveTo).toHaveBeenCalledWith(
      event.pose.x - 0.2,
      event.pose.y,
    );
  expect(recording.translate).toHaveBeenCalledWith(
    demo.playback.state.state.pose.x,
    demo.playback.state.state.pose.y,
  );
  demo.dispose();
});
it('opens from scenario selection, isolates the attempt, and returns with Escape', () => {
  vi.useFakeTimers();
  setLanguage('en');
  const session = new Session();
  const input = new KeyboardInput();
  const store = new Persistence();
  const router = createRouter(
    session,
    store,
    input,
    document.createElement('header'),
    () => undefined,
  );
  router.element.querySelector('button')?.click();
  const watch = router.element.querySelector<HTMLButtonElement>(
    '[aria-label^="Watch:"]',
  );
  expect(watch).not.toBeNull();
  watch?.click();
  expect(router.element.dataset.screen).toBe('demo');
  vi.advanceTimersByTime(120 * TICK_DT * 1000);
  expect(session.simulation.tick).toBe(0);
  expect(session.paused).toBe(true);
  const { ctx } = createContextMock();
  expect(router.renderDemo(ctx)).toBe(true);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  expect(router.element.dataset.screen).toBe('scenarios');
  expect(router.renderDemo(ctx)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  router.dispose();
  input.dispose();
});
