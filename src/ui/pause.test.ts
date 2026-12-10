// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { KeyboardInput } from '../game/input';
import { GameLoop } from '../game/loop';
import { Persistence } from '../game/persistence';
import { Session } from '../game/session';
import { setLanguage } from '../i18n/i18n';
import { createRouter } from './router';
let dispose: () => void;
beforeEach(() => {
  localStorage.clear();
  setLanguage('en');
});
afterEach(() => {
  dispose();
  document.body.replaceChildren();
  setLanguage('es');
});
function setup() {
  const session = new Session();
  const store = new Persistence();
  const input = new KeyboardInput();
  const hud = document.createElement('header');
  const pause = document.createElement('button');
  hud.append(pause);
  document.body.append(hud);
  const loop = new GameLoop(
    session,
    input,
    () => {
      router.update();
    },
    (action) => {
      router.action(action);
    },
  );
  const router = createRouter(session, store, input, hud, () => {
    loop.resetClock();
  });
  pause.addEventListener('click', () => {
    router.action('pause');
  });
  dispose = () => {
    router.dispose();
    input.dispose();
  };
  const click = (name: string): void => {
    const control = [...router.element.querySelectorAll('button')].find(
      (item) => item.textContent === name,
    );
    if (!control) throw new Error(`Missing ${name}`);
    control.click();
  };
  const escape = (): void => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    loop.stepTicks(0);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
  };
  return { session, store, input, router, loop, click, escape, hud };
}
it('Esc toggles the overlay and focus moves to Resume', () => {
  const { router, escape, session, hud } = setup();
  router.enterDriving();
  escape();
  expect(session.paused).toBe(true);
  expect(router.element.querySelector('[role="dialog"]')).not.toBeNull();
  expect(document.activeElement?.textContent).toBe('Resume');
  expect(hud.hidden).toBe(true);
  escape();
  expect(session.paused).toBe(false);
  expect(router.element.hidden).toBe(true);
});
it('routes menus, mode selection, settings, restart and quit with paused simulation', () => {
  const { session, click, router, loop, store } = setup();
  loop.stepTicks(60);
  expect(session.simulation.tick).toBe(0);
  click('Start');
  click('Reverse parallel parking on the left');
  click('Exam');
  expect(session.scenario.id).toBe('par-rev-left');
  expect(store.load().lastMode).toBe('exam');
  loop.stepTicks(5);
  expect(session.simulation.tick).toBe(5);
  router.action('pause');
  click('Settings');
  loop.stepTicks(60);
  expect(session.simulation.tick).toBe(5);
  const select = router.element.querySelector('select');
  if (!select) throw new Error('Missing language');
  select.value = 'es';
  select.dispatchEvent(new Event('change'));
  expect(router.element.textContent).toContain('Idioma');
  expect(store.load().language).toBe('es');
  click('Volver');
  click('Reiniciar');
  expect(session.simulation.tick).toBe(0);
  expect(session.paused).toBe(false);
  router.action('pause');
  click('Salir al men\u00fa principal');
  expect(router.element.dataset.screen).toBe('menu');
  expect(session.paused).toBe(true);
});
it('traps overlay focus and keeps menu Space and arrow keys available to native controls', () => {
  const { router } = setup();
  const controls = router.element.querySelectorAll('button');
  const first = controls[0];
  const last = controls[1];
  first?.focus();
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code: 'Tab', shiftKey: true }),
  );
  expect(document.activeElement).toBe(last);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' }));
  expect(document.activeElement).toBe(first);
  for (const code of ['Space', 'ArrowDown']) {
    const event = new KeyboardEvent('keydown', { code, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  }
});
it('persists a completed result once and permits saving another attempt after restart', () => {
  const { router, session, store } = setup();
  router.enterDriving();
  session.finish();
  router.update();
  const first = store.load().best[session.scenario.id]?.guided;
  expect(first).toMatchObject({ outcome: 'NOT_COMPLETED', score: 0 });
  store.resetProgress();
  router.update();
  expect(store.load().best).toEqual({});
  router.action('restart');
  session.finish();
  router.update();
  expect(store.load().best[session.scenario.id]?.guided).toBeDefined();
});

it('R restarts immediately from the pause overlay', () => {
  const { router, loop, session } = setup();
  router.enterDriving();
  loop.stepTicks(12);
  router.action('pause');
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  expect(session.simulation.tick).toBe(0);
  expect(session.paused).toBe(false);
  expect(router.element.hidden).toBe(true);
});
