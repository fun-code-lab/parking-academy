// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import type { AttemptResult } from '../game/session';
import { Session } from '../game/session';
import { KeyboardInput } from '../game/input';
import { Persistence } from '../game/persistence';
import { setLanguage, t } from '../i18n/i18n';
import { createResults } from './results';
import { createRouter } from './router';
import { createHud } from './hud';

afterEach(() => {
  setLanguage('es');
  localStorage.clear();
  document.body.replaceChildren();
});
function result() {
  const session = new Session();
  session.finish();
  const result = session.result;
  if (!result) throw new Error('Missing result');
  return result;
}
const actions = { retry: () => {}, back: () => {} };
it('keeps parked feedback visible in results and restores it to the HUD on retry', () => {
  const session = new Session();
  const input = new KeyboardInput();
  const hud = createHud(
    session,
    () => {},
    () => {},
  );
  document.body.append(hud.element);
  const router = createRouter(
    session,
    new Persistence(),
    input,
    hud.element,
    () => {},
  );
  try {
    router.enterDriving();
    session.setVehicleState({
      pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
      gear: 'R',
      v: 0,
      delta: 0,
    });
    const neutral = {
      up: false,
      down: false,
      left: false,
      right: false,
      brake: false,
      center: false,
    };
    for (let tick = 0; tick < 60; tick++) session.step(neutral);
    hud.update();
    const banner = hud.element.querySelector<HTMLElement>(
      '[data-feedback="parked"]',
    );
    router.update();
    expect(session.parked).toBe(true);
    expect(hud.element.hidden).toBe(true);
    expect(banner?.hidden).toBe(false);
    expect(router.element.contains(banner)).toBe(true);
    expect(banner?.closest('[hidden]')).toBeNull();
    router.action('restart');
    hud.update();
    expect(hud.element.contains(banner)).toBe(true);
    expect(banner?.hidden).toBe(true);
    expect(router.element.querySelector('.feedback')).toBeNull();
  } finally {
    router.dispose();
    hud.dispose();
    input.dispose();
  }
});
it('renders outcome, score and metrics', () => {
  setLanguage('en');
  const original = result();
  const value = {
    ...original,
    evaluation: { ...original.evaluation, score: 82.25 },
    metrics: {
      ...original.metrics,
      collisions: 2,
      directionChanges: 4,
      seconds: 61.2,
      lateralOffset: 0.23,
      headingError: Math.PI / 60,
    },
  };
  const element = createResults(value, actions);
  expect(element.textContent).toContain('Not completed');
  expect(element.textContent).toContain('Score: 82.3/100');
  expect(element.textContent).toContain('Reference');
  for (const [key, expected] of [
    ['collisions', '2'],
    ['directionChanges', '4'],
    ['seconds', '61.2 s'],
    ['lateralOffset', '0.23 m'],
    ['headingError', '3.0°'],
  ] as const) {
    const cells = element.querySelectorAll(`[data-metric="${key}"] td`);
    expect(cells[0]?.textContent).toBe(expected);
    expect(cells).toHaveLength(2);
  }
  expect(
    element.querySelector('[data-metric="directionChanges"] td:last-child')
      ?.textContent,
  ).toBe(String(value.referenceMetrics.directionChanges));
});
it('renders up to three translated diagnosis messages with parameters', () => {
  const value: AttemptResult = {
    ...result(),
    diagnosis: [
      { code: 'diag.late' as const, params: { distance: 1.2 } },
      {
        code: 'diag.collision.reverse' as const,
        params: { obstacle: 'car-1' },
      },
      { code: 'diag.position.heading' as const, params: { angle: 4 } },
      { code: 'diag.clean' as const, params: {} },
    ],
  };
  for (const language of ['en', 'es']) {
    setLanguage(language);
    const items = createResults(value, actions).querySelectorAll('li');
    expect(items).toHaveLength(3);
    value.diagnosis.slice(0, 3).forEach((message, index) => {
      expect(items[index]?.textContent).toBe(t(message.code, message.params));
    });
    expect(items[0]?.textContent).toContain('1.2');
    expect(items[1]?.textContent).toContain('car-1');
  }
  expect(
    createResults({ ...value, diagnosis: [] }, actions).querySelector('li')
      ?.textContent,
  ).toBe(t('diag.clean'));
});
it('names the obstacle that was hit instead of showing its id', () => {
  const original = result();
  const obstacles = original.record.scenario.obstacles;
  const names = {
    en: { car: 'a parked car', wall: 'the wall' },
    es: { car: 'un coche aparcado', wall: 'la pared' },
  };
  for (const language of ['en', 'es'] as const) {
    setLanguage(language);
    for (const kind of ['car', 'wall'] as const) {
      const hit = obstacles.find((obstacle) => obstacle.kind === kind);
      if (!hit) throw new Error(`Missing ${kind}`);
      const text = createResults(
        {
          ...original,
          diagnosis: [
            { code: 'diag.collision.forward', params: { obstacle: hit.id } },
          ],
        },
        actions,
      ).querySelector('li')?.textContent;
      expect(text).toContain(names[language][kind]);
      expect(text).not.toContain(hit.id);
    }
  }
});
it('retry restarts the same scenario and mode', () => {
  setLanguage('en');
  const session = new Session('par-rev-left', 'exam');
  const input = new KeyboardInput();
  const store = new Persistence();
  const router = createRouter(
    session,
    store,
    input,
    document.createElement('header'),
    () => {},
  );
  try {
    router.enterDriving();
    session.finish();
    router.update();
    expect(router.element.dataset.screen).toBe('results');
    expect(session.paused).toBe(true);
    expect(store.load().best['par-rev-left']?.exam).toBeDefined();
    setLanguage('es');
    expect(router.element.textContent).toContain(t('results.title'));
    const retry = [...router.element.querySelectorAll('button')].find(
      (item) => item.textContent === t('results.retry'),
    );
    retry?.click();
    expect(router.element.dataset.screen).toBe('driving');
    expect(session.scenario.id).toBe('par-rev-left');
    expect(session.mode).toBe('exam');
    expect(session.simulation.tick).toBe(0);
    expect(session.result).toBeNull();
    expect(session.paused).toBe(false);
    session.finish();
    router.update();
    [...router.element.querySelectorAll('button')]
      .find((item) => item.textContent === t('menu.back'))
      ?.click();
    expect(router.element.dataset.screen).toBe('scenarios');
  } finally {
    router.dispose();
    input.dispose();
  }
});
it('provides replay callback when available and disables it until supplied', () => {
  let called = false;
  const value = result();
  expect(
    createResults(value, actions).querySelectorAll('button')[1]?.disabled,
  ).toBe(true);
  const element = createResults(value, {
    ...actions,
    replay: () => {
      called = true;
    },
  });
  element.querySelectorAll('button')[1]?.click();
  expect(called).toBe(true);
});
