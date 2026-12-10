// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { Session } from '../game/session';
import { KeyboardInput } from '../game/input';
import { Persistence } from '../game/persistence';
import { setLanguage, t } from '../i18n/i18n';
import { listScenarios } from '../sim/scenario/catalog';
import { getReferenceScript } from '../sim/reference/registry';
import { runScript } from '../sim/reference/runner';
import { createContextMock } from '../render2d/contextMock';
import { createReplay } from './replay';
import { createRouter } from './router';

afterEach(() => {
  vi.useRealTimers();
  setLanguage('es');
  document.body.replaceChildren();
});
function completed(id = 'perp-rev-right') {
  const session = new Session(id);
  const reference = runScript(
    session.scenario,
    getReferenceScript(session.scenario.referenceScriptId),
  );
  for (const frame of reference.frames) session.step(frame);
  session.finish();
  const result = session.result;
  if (!result) throw new Error('Missing result');
  return result;
}
it('replay final state equals the attempt final state', () => {
  for (const scenario of listScenarios()) {
    const result = completed(scenario.id);
    const final = structuredClone(result.record.trajectory.at(-1));
    // Poison cached poses and events: playback must be derived exclusively from inputs.
    const poisoned = {
      ...result,
      record: { ...result.record, trajectory: [], events: [] },
    };
    const replay = createReplay(poisoned, () => {});
    replay.playback.seek(replay.playback.lastTick);
    expect(replay.playback.state).toEqual(final);
    expect(replay.attempt.trajectory).toEqual(result.record.trajectory);
    expect(poisoned.record.trajectory).toEqual([]);
    replay.dispose();
  }
});
it('scrub bar seeks to the chosen tick', () => {
  vi.useFakeTimers();
  const result = completed();
  const replay = createReplay(result, () => {});
  const seek = replay.element.querySelector('input');
  if (!seek) throw new Error('Missing scrub bar');
  replay.element.querySelector('button')?.click();
  seek.value = '123';
  seek.dispatchEvent(new Event('input'));
  expect(replay.playback.tick).toBe(123);
  expect(replay.playback.state).toEqual(result.record.trajectory[123]);
  const { ctx, recording } = createContextMock();
  replay.render(ctx);
  const pose = replay.playback.state.state.pose;
  expect(recording.translate).toHaveBeenCalledWith(pose.x, pose.y);
  setLanguage('en');
  expect(replay.playback.tick).toBe(123);
  expect(replay.element.textContent).toContain(t('replay.title'));
  const select = replay.element.querySelector('select');
  if (!select) throw new Error('Missing speed');
  select.value = '2';
  select.dispatchEvent(new Event('change'));
  replay.element.querySelector('button')?.click();
  vi.advanceTimersByTime(1000);
  expect(replay.playback.tick).toBeGreaterThan(230);
  replay.dispose();
  expect(vi.getTimerCount()).toBe(0);
});
it('diagnosis markers are placed at attempt event poses', () => {
  const result = completed();
  const replay = createReplay(
    { ...result, diagnosis: [{ code: 'diag.early', params: {}, tick: 100 }] },
    () => {},
  );
  expect(replay.markers.length).toBeGreaterThan(0);
  const { ctx, recording } = createContextMock();
  replay.playback.seek(replay.playback.lastTick);
  replay.render(ctx);
  for (const event of [...replay.markers, ...replay.diagnoses]) {
    const pose = replay.attempt.trajectory[event.tick ?? 0]?.state.pose;
    expect(event.pose).toEqual(pose);
    expect(recording.moveTo).toHaveBeenCalledWith(
      (pose?.x ?? 0) - 0.2,
      pose?.y,
    );
  }
  for (const trajectory of [
    replay.attempt.trajectory,
    replay.reference.trajectory,
  ])
    for (const point of trajectory.slice(1))
      expect(recording.lineTo).toHaveBeenCalledWith(point.rear.x, point.rear.y);
  const ghost =
    replay.reference.trajectory[
      Math.min(replay.playback.tick, replay.reference.trajectory.length - 1)
    ];
  expect(recording.translate).toHaveBeenCalledWith(
    ghost?.state.pose.x,
    ghost?.state.pose.y,
  );
  expect(recording.strokeRect).toHaveBeenCalled();
  replay.dispose();
});
it('opens from results, preserves the completed attempt, and returns with Escape', () => {
  vi.useFakeTimers();
  const session = new Session();
  const input = new KeyboardInput();
  const router = createRouter(
    session,
    new Persistence(),
    input,
    document.createElement('header'),
    () => {},
  );
  router.enterDriving();
  session.finish();
  router.update();
  const result = session.result;
  const replay = [...router.element.querySelectorAll('button')].find(
    (button) => button.textContent === t('results.replay'),
  );
  expect(replay?.disabled).toBe(false);
  replay?.click();
  expect(router.element.dataset.screen).toBe('replay');
  vi.advanceTimersByTime(1000);
  setLanguage('en');
  expect(router.element.dataset.screen).toBe('replay');
  expect(router.renderDemo(createContextMock().ctx)).toBe(true);
  expect(session.result).toEqual(result);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  expect(router.element.dataset.screen).toBe('results');
  expect(vi.getTimerCount()).toBe(0);
  router.dispose();
  input.dispose();
});
