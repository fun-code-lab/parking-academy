// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { KeyboardInput } from '../game/input';
import { Persistence } from '../game/persistence';
import { Session } from '../game/session';
import { setLanguage } from '../i18n/i18n';
import { getScenario } from '../sim/scenario/catalog';
import * as demoModule from './demo';
import { createRouter } from './router';

let dispose = (): void => {};
afterEach(() => {
  dispose();
  vi.restoreAllMocks();
  localStorage.clear();
  setLanguage('es');
});

function setup() {
  const session = new Session();
  const progress = new Persistence();
  const input = new KeyboardInput();
  const router = createRouter(
    session,
    progress,
    input,
    document.createElement('div'),
    () => {},
  );
  dispose = () => {
    router.dispose();
    input.dispose();
  };
  const click = (label: string): void => {
    const found = [...router.element.querySelectorAll('button')].find(
      (item) => item.textContent === label,
    );
    expect(found, label).toBeDefined();
    found?.click();
  };
  return { session, progress, router, click };
}

it('mode buttons render in order guided, practice, exam, challenge', () => {
  const { router, click } = setup();
  setLanguage('es');
  click('Empezar');
  router.element.querySelector('button')?.click();
  const labels = () =>
    [...router.element.querySelectorAll('button')].map(
      (item) => item.textContent,
    );
  expect(labels().slice(0, 4)).toEqual([
    'Guiado',
    'Práctica',
    'Examen',
    'Desafío',
  ]);
  setLanguage('en');
  expect(labels().slice(0, 4)).toEqual([
    'Guided',
    'Practice',
    'Exam',
    'Challenge',
  ]);
  const described = router.element.querySelector('[aria-describedby]');
  expect(described?.textContent).toBe('Challenge');
  expect(
    router.element.querySelector('#challenge-description')?.textContent,
  ).not.toBe('');
});

it('plays and saves challenge, and its demo uses the narrow geometry', () => {
  const demo = vi.spyOn(demoModule, 'createDemo');
  const { session, progress, router, click } = setup();
  setLanguage('en');
  click('Start');
  router.element.querySelector('button')?.click();
  click('Challenge');
  expect(session.mode).toBe('challenge');
  expect(session.scenario).toEqual(
    getScenario('perp-rev-right', { challenge: true }),
  );
  session.finish();
  router.update();
  expect(progress.load().lastMode).toBe('challenge');
  expect(progress.load().best['perp-rev-right']?.challenge).toBeDefined();
  expect(new Persistence().load()).toEqual(progress.load());
  expect(router.element.querySelector('[data-result-mode]')?.textContent).toBe(
    'Mode: Challenge',
  );
  click('Back');
  click('Watch the manoeuvre');
  expect(demo.mock.calls.at(-1)?.[2]).toEqual({ challenge: true });
});
