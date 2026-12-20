import type { InputFrame } from '../sim/types';
import type { MirrorTiltAction } from './mirrorTilt';

export type Action = 'pause' | 'restart' | 'toggleView' | MirrorTiltAction;

const CONTROL_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'KeyC',
]);

/** Keys the browser would otherwise use to scroll. */
const SCROLL_CODES = new Set(['Space', 'PageUp', 'PageDown', 'Home']);

function actionFor(code: string): Action | undefined {
  switch (code) {
    case 'Escape':
      return 'pause';
    case 'KeyR':
      return 'restart';
    case 'KeyV':
      return 'toggleView';
    case 'PageUp':
      return 'mirrorUp';
    case 'PageDown':
      return 'mirrorDown';
    case 'Home':
      return 'mirrorReset';
    default:
      return undefined;
  }
}

/** Live controls sampled by the caller once per simulation tick. */
export class KeyboardInput {
  private readonly held = new Set<string>();
  private actions: Action[] = [];
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.clear();
  }

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clear);
    document.addEventListener('visibilitychange', this.clear);
  }

  sample(): InputFrame {
    return {
      up: this.held.has('ArrowUp'),
      down: this.held.has('ArrowDown'),
      left: this.held.has('ArrowLeft'),
      right: this.held.has('ArrowRight'),
      brake: this.held.has('Space'),
      center: this.held.has('KeyC'),
    };
  }

  consumeActions(): Action[] {
    const actions = this.actions;
    this.actions = [];
    return actions;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clear);
    document.removeEventListener('visibilitychange', this.clear);
    this.clear();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (event.code.startsWith('Arrow') || SCROLL_CODES.has(event.code)) {
      event.preventDefault();
    }

    const action = actionFor(event.code);
    if (action !== undefined) {
      if (!event.repeat && !this.held.has(event.code)) {
        this.actions.push(action);
      }
      this.held.add(event.code);
    } else if (CONTROL_CODES.has(event.code)) {
      this.held.add(event.code);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private readonly clear = (): void => {
    this.held.clear();
    this.actions = [];
  };
}
