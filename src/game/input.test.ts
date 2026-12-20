// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test } from 'vitest';
import { KeyboardInput } from './input';
import { applyMirrorTilt, type MirrorTiltAction } from './mirrorTilt';

const NEUTRAL = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  center: false,
};
const CONTROLS = [
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['Space', 'brake'],
  ['KeyC', 'center'],
] as const;

let input: KeyboardInput;

function key(type: 'keydown' | 'keyup', code: string, repeat = false) {
  const event = new KeyboardEvent(type, { code, repeat, cancelable: true });
  window.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  input = new KeyboardInput();
});

afterEach(() => {
  input.dispose();
});

test('combined keys produce a combined frame', () => {
  expect(input.sample()).toEqual(NEUTRAL);
  key('keydown', 'ArrowDown');
  key('keydown', 'ArrowLeft');
  expect(input.sample()).toEqual({ ...NEUTRAL, down: true, left: true });
  for (const [code] of CONTROLS) key('keydown', code);
  expect(input.sample()).toEqual({
    up: true,
    down: true,
    left: true,
    right: true,
    brake: true,
    center: true,
  });
});

test.each(CONTROLS)('keyup releases only that key: %s', (code, field) => {
  for (const [heldCode] of CONTROLS) key('keydown', heldCode);
  key('keyup', code);
  const expected = Object.fromEntries(CONTROLS.map(([, name]) => [name, true]));
  expect(input.sample()).toEqual({ ...expected, [field]: false });
});

test('blur releases all keys', () => {
  for (const [code] of CONTROLS) key('keydown', code);
  key('keydown', 'Escape');
  window.dispatchEvent(new Event('blur'));
  expect(input.sample()).toEqual(NEUTRAL);
  expect(input.consumeActions()).toEqual([]);
  key('keydown', 'Escape');
  expect(input.consumeActions()).toEqual(['pause']);
});

test('visibilitychange releases all keys and clears pending actions', () => {
  for (const [code] of CONTROLS) key('keydown', code);
  key('keydown', 'KeyR');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(input.sample()).toEqual(NEUTRAL);
  expect(input.consumeActions()).toEqual([]);
});

test('arrow and space keydown are default-prevented', () => {
  for (const [code] of CONTROLS.filter(([, field]) => field !== 'center')) {
    expect(key('keydown', code).defaultPrevented).toBe(true);
    expect(key('keydown', code, true).defaultPrevented).toBe(true);
  }
  for (const code of ['KeyC', 'Escape', 'KeyR', 'KeyV', 'KeyA']) {
    expect(key('keydown', code).defaultPrevented).toBe(false);
  }
});

test('Space brakes with a focused HUD button and retains native behavior outside driving', () => {
  const button = document.createElement('button');
  document.body.append(button);
  button.focus();
  const press = () => {
    const event = new KeyboardEvent('keydown', {
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(event);
    return event;
  };
  try {
    expect(press().defaultPrevented).toBe(true);
    expect(input.sample().brake).toBe(true);
    input.setEnabled(false);
    expect(press().defaultPrevented).toBe(false);
    expect(input.sample()).toEqual(NEUTRAL);
  } finally {
    button.remove();
  }
});

test('Escape produces a single pause action even with key repeat', () => {
  key('keydown', 'Escape');
  key('keydown', 'Escape', true);
  key('keydown', 'Escape', true);
  expect(input.consumeActions()).toEqual(['pause']);
  expect(input.consumeActions()).toEqual([]);
  key('keydown', 'Escape', true);
  expect(input.consumeActions()).toEqual([]);
  key('keyup', 'Escape');
  key('keydown', 'Escape');
  expect(input.consumeActions()).toEqual(['pause']);
});

test('actions preserve press order and ignore duplicate or repeated keydowns', () => {
  for (const code of ['KeyR', 'KeyV', 'Escape']) {
    key('keydown', code);
    key('keydown', code);
    key('keydown', code, true);
  }
  expect(input.consumeActions()).toEqual(['restart', 'toggleView', 'pause']);
  expect(input.sample()).toEqual(NEUTRAL);
  for (const code of ['KeyR', 'KeyV']) {
    key('keyup', code);
    key('keydown', code);
  }
  expect(input.consumeActions()).toEqual(['restart', 'toggleView']);
});

test('uses physical codes and ignores unrelated keys', () => {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code: 'KeyA', key: 'ArrowUp' }),
  );
  expect(input.sample()).toEqual(NEUTRAL);
  expect(input.consumeActions()).toEqual([]);
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'a' }),
  );
  expect(input.sample()).toEqual({ ...NEUTRAL, up: true });
});

test('samples remain detached and sampling does not consume held controls', () => {
  key('keydown', 'ArrowUp');
  const first = input.sample();
  first.up = false;
  expect(input.sample()).toEqual({ ...NEUTRAL, up: true });
  key('keyup', 'ArrowUp');
  expect(input.sample()).toEqual(NEUTRAL);
});

test('dispose removes all listeners and clears controls and actions', () => {
  key('keydown', 'ArrowUp');
  key('keydown', 'Escape');
  input.dispose();
  expect(input.sample()).toEqual(NEUTRAL);
  expect(input.consumeActions()).toEqual([]);
  expect(key('keydown', 'Space').defaultPrevented).toBe(false);
  key('keydown', 'KeyR');
  key('keyup', 'ArrowUp');
  window.dispatchEvent(new Event('blur'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(input.sample()).toEqual(NEUTRAL);
  expect(input.consumeActions()).toEqual([]);
});

test('tilt keys step the tilt and reset restores the default', () => {
  let tilt = -10;
  const press = (code: string) => {
    expect(key('keydown', code).defaultPrevented).toBe(true);
    key('keydown', code, true);
    key('keyup', code);
    for (const action of input.consumeActions())
      tilt = applyMirrorTilt(action as MirrorTiltAction, tilt);
    return tilt;
  };
  expect(press('PageDown')).toBe(-13);
  expect(press('PageDown')).toBe(-16);
  expect(press('PageDown')).toBe(-19);
  expect(press('PageDown')).toBe(-20);
  expect(press('PageDown')).toBe(-20);
  expect(press('PageUp')).toBe(-17);
  expect(press('Home')).toBe(-10);
  for (const expected of [-7, -4, -1, 0, 0])
    expect(press('PageUp')).toBe(expected);
  expect(press('Home')).toBe(-10);
  expect(input.sample()).toEqual(NEUTRAL);
  input.setEnabled(false);
  expect(key('keydown', 'Home').defaultPrevented).toBe(false);
  expect(input.consumeActions()).toEqual([]);
});
