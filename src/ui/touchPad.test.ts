// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { KeyboardInput } from '../game/input';
import { Persistence } from '../game/persistence';
import { Session } from '../game/session';
import { setLanguage } from '../i18n/i18n';
import { createSettings } from './settings';
import { createTouchPad, isTouchDevice, padKeys } from './touchPad';
import { createViewSwitch } from './viewSwitch';

let input: KeyboardInput;

beforeEach(() => {
  input = new KeyboardInput();
});

afterEach(() => {
  input.dispose();
  setLanguage('es');
  localStorage.clear();
  document.body.replaceChildren();
  document.body.className = '';
});

describe('pad geometry', () => {
  test.each([
    [0, -40, ['ArrowUp']],
    [0, 40, ['ArrowDown']],
    [-40, 0, ['ArrowLeft']],
    [40, 0, ['ArrowRight']],
    [-30, -30, ['ArrowUp', 'ArrowLeft']],
    [30, -30, ['ArrowUp', 'ArrowRight']],
    [-30, 30, ['ArrowDown', 'ArrowLeft']],
    [30, 30, ['ArrowDown', 'ArrowRight']],
    [3, -3, ['Space']],
  ])('a finger at (%i, %i) holds %j', (dx, dy, keys) => {
    expect(padKeys(dx, dy, 80)).toEqual(keys);
  });
});

describe('touch input', () => {
  test('fingers combine with each other and are let go one by one', () => {
    input.touchDown(1, ['ArrowUp']);
    input.touchDown(2, ['ArrowLeft']);
    expect(input.sample()).toMatchObject({ up: true, left: true });
    input.touchUp(1);
    expect(input.sample()).toMatchObject({ up: false, left: true });
  });

  test('a finger still down after the input is disabled does nothing', () => {
    input.touchDown(1, ['ArrowUp']);
    input.setEnabled(false);
    input.touchDown(2, ['ArrowDown']);
    input.setEnabled(true);
    input.touchMove(1, ['ArrowUp']);
    expect(input.sample()).toMatchObject({ up: false, down: false });
  });
});

describe('touch pad', () => {
  const pointer = (type: string, clientX: number, clientY: number) =>
    new PointerEvent(type, { pointerId: 7, clientX, clientY, bubbles: true });

  test('is on the page only while driving', () => {
    const pad = createTouchPad(input);
    expect(pad.element.isConnected).toBe(false);
    pad.update(true);
    expect(pad.element.isConnected).toBe(true);
    expect(document.body.classList.contains('touch-driving')).toBe(true);
    pad.update(false);
    expect(pad.element.isConnected).toBe(false);
    expect(document.body.classList.contains('touch-driving')).toBe(false);
  });

  test('a finger drives, slides and lifts', () => {
    const pad = createTouchPad(input);
    pad.update(true);
    pad.element.getBoundingClientRect = () => new DOMRect(0, 0, 160, 160);
    pad.element.dispatchEvent(pointer('pointerdown', 80, 10));
    expect(input.sample()).toMatchObject({ up: true, down: false });
    expect(
      pad.element.querySelector('[data-code="ArrowUp"]')?.classList,
    ).toContain('pressed');
    pad.element.dispatchEvent(pointer('pointermove', 80, 150));
    expect(input.sample()).toMatchObject({ up: false, down: true });
    pad.element.dispatchEvent(pointer('pointerup', 80, 150));
    expect(input.sample()).toMatchObject({ down: false });
    pad.dispose();
  });

  test('labels follow the language', () => {
    const pad = createTouchPad(input);
    const brake = () =>
      pad.element
        .querySelector('[data-code="Space"]')
        ?.getAttribute('aria-label');
    expect(brake()).toBe('Frenar');
    setLanguage('en');
    expect(brake()).toBe('Brake');
    pad.dispose();
  });

  test('only a coarse main pointer counts as a phone or tablet', () => {
    const win = (matches: boolean) =>
      ({ matchMedia: () => ({ matches }) }) as unknown as Window;
    expect(isTouchDevice(win(true))).toBe(true);
    expect(isTouchDevice(win(false))).toBe(false);
    expect(isTouchDevice({} as Window)).toBe(false);
  });
});

describe('minimap setting', () => {
  test('is saved from the settings screen', () => {
    const element = createSettings(new Persistence(), () => undefined);
    const box = element.querySelector<HTMLInputElement>(
      '[data-preference="minimap"]',
    );
    expect(box?.checked).toBe(true);
    if (!box) throw new Error('no checkbox');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(new Persistence().preferences.minimap).toBe(false);
  });

  test('hides the minimap of the driver view, at once', async () => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    const session = new Session();
    let enabled = false;
    const view = createViewSwitch(
      session,
      canvas,
      () => [],
      vi.fn(),
      () => Promise.resolve({ render: vi.fn(), dispose: vi.fn() }),
      undefined,
      () => enabled,
    );
    session.toggleView();
    view.render(true);
    await Promise.resolve();
    expect(view.render(true)).toBe(true);
    expect(view.minimap.isConnected).toBe(false);
    enabled = true;
    view.render(true);
    expect(view.minimap.isConnected).toBe(true);
    view.dispose();
  });
});
