import type { KeyboardInput } from '../game/input';
import { onLanguageChange, t } from '../i18n/i18n';

/** A finger this close to the middle of the pad (share of its half) brakes. */
export const PAD_BRAKE_ZONE = 0.3;

/** Eight 45° sectors, counter-clockwise from the right. Diagonals hold two. */
const SECTORS: readonly (readonly string[])[] = [
  ['ArrowRight'],
  ['ArrowUp', 'ArrowRight'],
  ['ArrowUp'],
  ['ArrowUp', 'ArrowLeft'],
  ['ArrowLeft'],
  ['ArrowDown', 'ArrowLeft'],
  ['ArrowDown'],
  ['ArrowDown', 'ArrowRight'],
];

/**
 * Keys held by a finger at (dx, dy), in screen pixels, from the middle of a pad
 * of radius `half`. A car is driven and steered at once, hence the diagonals.
 */
export function padKeys(
  dx: number,
  dy: number,
  half: number,
): readonly string[] {
  if (Math.hypot(dx, dy) < half * PAD_BRAKE_ZONE) return ['Space'];
  const sector = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
  return SECTORS[(sector + 8) % 8] ?? [];
}

/** The main pointer is a finger: a phone or a tablet. */
export function isTouchDevice(win: Window): boolean {
  return (
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(pointer: coarse)').matches
  );
}

const KEYS = [
  ['ArrowUp', 'up', '▲'],
  ['ArrowLeft', 'left', '◀'],
  ['Space', 'brake', '■'],
  ['ArrowRight', 'right', '▶'],
  ['ArrowDown', 'down', '▼'],
] as const;

/** On-screen driving pad. It is attached to the page only while driving. */
export function createTouchPad(
  input: Pick<KeyboardInput, 'touchDown' | 'touchMove' | 'touchUp' | 'touched'>,
) {
  const element = document.createElement('div');
  element.className = 'touch-pad';
  element.setAttribute('role', 'group');
  const keys = KEYS.map(([code, name, symbol]) => {
    const key = document.createElement('span');
    key.className = 'touch-key';
    key.dataset.code = code;
    key.textContent = symbol;
    key.setAttribute('role', 'img');
    element.append(key);
    return { key, code, name };
  });

  const label = (): void => {
    element.setAttribute('aria-label', t('touchPad.label'));
    for (const { key, name } of keys)
      key.setAttribute('aria-label', t(`touchPad.${name}`));
  };
  label();
  const stopLanguage = onLanguageChange(label);

  const show = (): void => {
    const touched = input.touched;
    for (const { key, code } of keys)
      key.classList.toggle('pressed', touched.includes(code));
  };
  const pointed = (event: PointerEvent): readonly string[] => {
    const box = element.getBoundingClientRect();
    return padKeys(
      event.clientX - (box.left + box.width / 2),
      event.clientY - (box.top + box.height / 2),
      box.width / 2,
    );
  };
  element.addEventListener('pointerdown', (event) => {
    // No focus, text selection or emulated mouse press from the pad.
    event.preventDefault();
    // The finger stays with the pad even if it slides off it.
    if (typeof element.setPointerCapture === 'function')
      element.setPointerCapture(event.pointerId);
    input.touchDown(event.pointerId, pointed(event));
    show();
  });
  element.addEventListener('pointermove', (event) => {
    input.touchMove(event.pointerId, pointed(event));
    show();
  });
  for (const type of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const)
    element.addEventListener(type, (event) => {
      input.touchUp(event.pointerId);
      show();
    });
  // A long press would otherwise open the browser's menu.
  element.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    element,
    /** Called every frame: the pad is on the page while the player drives. */
    update(driving: boolean): void {
      document.body.classList.toggle('touch-driving', driving);
      if (!driving) {
        element.remove();
        return;
      }
      if (!element.isConnected) document.body.append(element);
      show();
    },
    dispose(): void {
      stopLanguage();
      element.remove();
      document.body.classList.remove('touch-driving');
    },
  };
}
