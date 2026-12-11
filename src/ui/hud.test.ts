// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { Session } from '../game/session';
import { createHud } from './hud';
import es from '../i18n/es.json';
import en from '../i18n/en.json';
import { setLanguage } from '../i18n/i18n';

test('language changes refresh every HUD label immediately and preserve the attempt', () => {
  const session = new Session();
  session.togglePause();
  const hud = createHud(session, vi.fn(), vi.fn());
  const state = session.simulation.state;
  const outputs = [...hud.element.querySelectorAll('output')];
  try {
    setLanguage('en');
    expect(hud.element.querySelector('strong')?.textContent).toBe(
      en['scenarios.perp-rev-right'],
    );
    expect(hud.element.children[1]?.textContent).toBe(en.guided);
    for (const key of [
      'speed',
      'gear',
      'timer',
      'collisions',
      'steering',
    ] as const)
      expect(
        hud.element.querySelector(`[data-field="${key}"]`)?.parentElement
          ?.firstChild?.textContent,
      ).toBe(`${en[key]} `);
    expect(hud.element.querySelector('meter')?.getAttribute('aria-label')).toBe(
      en.steering,
    );
    expect(
      [...hud.element.querySelectorAll('button')].map(
        (button) => button.textContent,
      ),
    ).toEqual([en.resume, en.restart, en.finish, en['view.firstPerson']]);
    for (const key of [
      'collisionWarning',
      'invasionWarning',
      'parked',
    ] as const)
      expect(
        hud.element.querySelector(`[data-feedback="${key}"]`)?.textContent,
      ).toBe(en[key]);
    expect([...hud.element.querySelectorAll('output')]).toEqual(outputs);
    expect(session.simulation.state).toEqual(state);
    expect(session.paused).toBe(true);
    setLanguage('es');
    expect(hud.element.querySelector('button')?.textContent).toBe(es.resume);
    expect(
      hud.element.querySelector('[data-feedback="collisionWarning"]')
        ?.textContent,
    ).toBe('¡Colisión!');
    expect(
      hud.element.querySelector('[data-feedback="invasionWarning"]')
        ?.textContent,
    ).toBe('Estás invadiendo una plaza vecina');
    expect(
      hud.element.querySelector('[data-feedback="parked"]')?.textContent,
    ).toBe('¡Aparcado!');
    hud.dispose();
    setLanguage('en');
    expect(hud.element.querySelector('button')?.textContent).toBe(es.resume);
  } finally {
    hud.dispose();
    setLanguage('es');
  }
});

test('shows speed in km/h with one decimal and gear letter', () => {
  const session = new Session();
  const hud = createHud(session, vi.fn(), vi.fn());
  session.simulation.reset({
    pose: session.scenario.startPose,
    v: -1,
    gear: 'R',
    delta: 0,
  });
  hud.update();
  expect(hud.element.querySelector('[data-field="speed"]')?.textContent).toBe(
    '3.6 km/h',
  );
  expect(hud.element.querySelector('[data-field="gear"]')?.textContent).toBe(
    'R',
  );
});
test('updates timer, steering and pause state; buttons invoke their callbacks', () => {
  const session = new Session();
  const pause = vi.fn(() => {
    session.togglePause();
  });
  const restart = vi.fn(() => {
    session.restart();
  });
  const hud = createHud(session, pause, restart);
  for (let i = 0; i < 60; i++)
    session.step({
      up: true,
      down: false,
      left: true,
      right: false,
      center: false,
      brake: false,
    });
  hud.update();
  expect(hud.element.querySelector('[data-field="timer"]')?.textContent).toBe(
    '00:01',
  );
  expect(hud.element.querySelector('meter')?.getAttribute('value')).toBe('100');
  expect(hud.element.querySelector('meter')?.getAttribute('min')).toBe('-100');
  expect(hud.element.querySelector('meter')?.getAttribute('max')).toBe('100');
  expect(
    hud.element.querySelector<HTMLElement>('.steering-wheel')?.style.transform,
  ).toContain('rotate(');
  const buttons = hud.element.querySelectorAll('button');
  const pauseButton = buttons[0];
  const restartButton = buttons[1];
  if (!pauseButton || !restartButton) throw new Error('HUD buttons missing');
  pauseButton.click();
  hud.update();
  expect(pause).toHaveBeenCalledOnce();
  expect(pauseButton.textContent).toBe(es.resume);
  restartButton.click();
  hud.update();
  expect(restart).toHaveBeenCalledOnce();
  expect(hud.element.querySelector('[data-field="timer"]')?.textContent).toBe(
    '00:00',
  );
});
test('Spanish and English dictionaries have identical keys and nonempty text', () => {
  expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  for (const text of [...Object.values(es), ...Object.values(en)])
    expect(text.trim().length).toBeGreaterThan(0);
});

test('renders collision, invasion and parked feedback and clears it on restart', () => {
  const session = new Session();
  const hud = createHud(session, vi.fn(), vi.fn());
  const banner = (key: string) =>
    hud.element.querySelector<HTMLElement>(`[data-feedback="${key}"]`);
  expect(banner('collisionWarning')?.hidden).toBe(true);
  session.setVehicleState({
    pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
    gear: 'R',
    v: 0,
    delta: 0,
  });
  hud.update();
  expect(banner('invasionWarning')?.hidden).toBe(false);
  session.setVehicleState({
    pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
    gear: 'R',
    v: 0,
    delta: 0,
  });
  const idle = {
    up: false,
    down: false,
    left: false,
    right: false,
    center: false,
    brake: false,
  };
  for (let i = 0; i < 60; i++) session.step(idle);
  hud.update();
  expect(banner('parked')?.hidden).toBe(false);
  expect(banner('parked')?.textContent).toBe(es.parked);
  session.restart();
  for (let i = 0; i < 400; i++) session.step({ ...idle, up: true });
  hud.update();
  expect(
    hud.element.querySelector('[data-field="collisions"]')?.textContent,
  ).toBe('1');
  session.restart();
  hud.update();
  expect(banner('parked')?.hidden).toBe(true);
  expect(banner('invasionWarning')?.hidden).toBe(true);
  expect(
    hud.element.querySelector('[data-field="collisions"]')?.textContent,
  ).toBe('0');
});

test('exam HUD hides invasion warnings while practice shows them', () => {
  const session = new Session('perp-rev-right', 'exam');
  const hud = createHud(session, vi.fn(), vi.fn());
  const state = {
    pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
    gear: 'R' as const,
    v: 0,
    delta: 0,
  };
  session.setVehicleState(state);
  hud.update();
  expect(session.invadesNeighbour).toBe(true);
  expect(
    hud.element.querySelector<HTMLElement>('[data-feedback="invasionWarning"]')
      ?.hidden,
  ).toBe(true);
  session.loadScenario('perp-rev-right', 'practice');
  session.setVehicleState(state);
  hud.update();
  expect(
    hud.element.querySelector<HTMLElement>('[data-feedback="invasionWarning"]')
      ?.hidden,
  ).toBe(false);
});

test('hint panel shows the translated hint and hides outside guided', () => {
  const session = new Session();
  const hud = createHud(session, vi.fn(), vi.fn());
  const hint = hud.element.querySelector<HTMLElement>('.hint-panel');
  try {
    expect(hint?.hidden).toBe(false);
    expect(hint?.getAttribute('role')).toBe('status');
    const key = session.hintKey as keyof typeof es;
    expect(hint?.textContent).toBe(es[key]);
    setLanguage('en');
    expect(hint?.textContent).toBe(en[key]);
    session.setVehicleState({
      ...session.simulation.state,
      pose: { x: 100, y: 100, theta: 0 },
    });
    hud.update();
    expect(session.guidance?.corrective).toBe(true);
    expect(hint?.classList.contains('corrective')).toBe(true);
    expect(hint?.textContent).toBe(en[session.hintKey as keyof typeof en]);
    session.restart();
    hud.update();
    expect(hint?.classList.contains('corrective')).toBe(false);
    for (const mode of ['practice', 'exam'] as const) {
      session.loadScenario('perp-rev-right', mode);
      hud.update();
      expect(hint?.hidden).toBe(true);
      expect(hint?.textContent).toBe('');
    }
    session.loadScenario('perp-rev-right', 'guided');
    hud.update();
    expect(hint?.hidden).toBe(false);
    session.finish();
    hud.update();
    expect(hint?.hidden).toBe(true);
    expect(hint?.textContent).toBe('');
  } finally {
    hud.dispose();
    setLanguage('es');
  }
});

test.each(['guided', 'practice', 'exam'] as const)(
  'invasion warning visibility follows %s rules',
  (mode) => {
    const session = new Session('perp-rev-right', mode);
    const hud = createHud(session, vi.fn(), vi.fn());
    try {
      session.setVehicleState({
        pose: { x: 0.6, y: -3.85, theta: Math.PI / 2 },
        gear: 'R',
        v: 0,
        delta: 0,
      });
      hud.update();
      expect(session.invadesNeighbour).toBe(true);
      const banner = hud.element.querySelector<HTMLElement>(
        '[data-feedback="invasionWarning"]',
      );
      expect(banner?.hidden).toBe(!session.rules.invasionWarning);
      session.restart();
      hud.update();
      expect(banner?.hidden).toBe(true);
    } finally {
      hud.dispose();
    }
  },
);

test('steering names the side and Finish gives up the attempt', () => {
  const session = new Session();
  const hud = createHud(session, vi.fn(), vi.fn());
  const text = () =>
    hud.element.querySelector('[data-field="steering"]')?.textContent;
  try {
    expect(text()).toBe('centrada');
    session.simulation.reset({ ...session.simulation.state, delta: -0.2 });
    hud.update();
    expect(text()).toMatch(/^derecha \d+ %$/);
    const finish = [...hud.element.querySelectorAll('button')].find(
      (button) => button.textContent === es.finish,
    );
    finish?.click();
    expect(session.outcome).toBe('NOT_COMPLETED');
  } finally {
    hud.dispose();
  }
});

test('the view button names the view it switches to', () => {
  const session = new Session();
  const hud = createHud(session, vi.fn(), vi.fn());
  const button = hud.element.querySelector('[data-action="toggleView"]');
  try {
    setLanguage('es');
    hud.update();
    expect(button?.textContent).toBe(es['view.firstPerson']);
    session.toggleView();
    hud.update();
    expect(button?.textContent).toBe(es['view.topDown']);
    session.toggleView();
    hud.update();
    expect(button?.textContent).toBe(es['view.firstPerson']);
  } finally {
    hud.dispose();
  }
});
