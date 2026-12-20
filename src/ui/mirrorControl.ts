import type { MirrorTiltAction } from '../game/mirrorTilt';
import { getLanguage, t } from '../i18n/i18n';

const BUTTONS: readonly [MirrorTiltAction, string, string][] = [
  ['mirrorUp', 'mirrorTilt.up', '▲'],
  ['mirrorReset', 'mirrorTilt.reset', ''],
  ['mirrorDown', 'mirrorTilt.down', '▼'],
];

/** On-screen ▲ / reset / ▼ control for the side mirror tilt (FR-28). */
export function createMirrorControl(onAction: (a: MirrorTiltAction) => void) {
  const element = document.createElement('div');
  element.className = 'mirror-tilt';
  element.setAttribute('role', 'group');
  const buttons = BUTTONS.map(([action, key, symbol]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.textContent = symbol;
    button.addEventListener('click', () => {
      onAction(action);
    });
    element.append(button);
    return { button, key, action };
  });
  let shown = '';
  return {
    element,
    /** Refresh labels and the value; cheap enough to call every frame. */
    update(degrees: number): void {
      const state = `${getLanguage()} ${degrees.toString()}`;
      if (state === shown) return;
      shown = state;
      element.setAttribute('aria-label', t('mirrorTilt.group'));
      element.title = t('mirrorTilt.help');
      const value = t('results.degrees', { value: degrees });
      for (const { button, key, action } of buttons) {
        const label = t(key, { value });
        button.setAttribute('aria-label', label);
        button.title = label;
        // The middle button doubles as the readout of the current tilt.
        if (action === 'mirrorReset') button.textContent = value;
      }
    },
    place(left: number, top: number): void {
      element.style.left = `${left.toFixed(0)}px`;
      element.style.top = `${top.toFixed(0)}px`;
    },
    dispose(): void {
      element.remove();
    },
  };
}
