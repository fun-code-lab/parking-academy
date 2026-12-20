import type { KeyboardInput, Action } from '../game/input';
import type { Session } from '../game/session';
import { MODES, type Persistence } from '../game/persistence';
import { applyMirrorTilt } from '../game/mirrorTilt';
import { onLanguageChange, t } from '../i18n/i18n';
import { button, createMenu, screen } from './menu';
import { createScenarioSelect } from './scenarioSelect';
import { createSettings } from './settings';
import { createPause } from './pause';
import { createDemo } from './demo';
import { createReplay } from './replay';
import { createResults } from './results';

type Screen =
  | 'menu'
  | 'scenarios'
  | 'mode'
  | 'driving'
  | 'pause'
  | 'settings'
  | 'results'
  | 'demo'
  | 'replay';
export function createRouter(
  session: Session,
  progress: Persistence,
  input: KeyboardInput,
  hud: HTMLElement,
  resetClock: () => void,
) {
  const element = document.createElement('main');
  element.id = 'screens';
  let current: Screen = 'menu';
  let settingsBack: Screen = 'menu';
  let selected = session.scenario.id;
  let saved = false;
  let demo: ReturnType<typeof createDemo> | null = null;
  let replay: ReturnType<typeof createReplay> | null = null;
  const feedback = hud.querySelector<HTMLElement>('.feedback');
  let drivingFocus: HTMLElement | null = null;
  const show = (next: Screen, focus = true): void => {
    if (current === 'driving' && next === 'pause')
      drivingFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    demo?.dispose();
    demo = null;
    replay?.dispose();
    replay = null;
    // Keep the terminal parking feedback visible when results replace the HUD.
    if (feedback) hud.append(feedback);
    current = next;
    input.setEnabled(next === 'driving');
    session.paused = next !== 'driving';
    resetClock();
    hud.hidden = next !== 'driving';
    element.hidden = next === 'driving';
    element.dataset.screen = next;
    element.replaceChildren();
    let content: HTMLElement;
    switch (next) {
      case 'menu':
        content = createMenu(
          () => {
            show('scenarios');
          },
          () => {
            settingsBack = 'menu';
            show('settings');
          },
        );
        break;
      case 'scenarios':
        content = createScenarioSelect(
          progress,
          (id) => {
            selected = id;
            show('mode');
          },
          () => {
            show('menu');
          },
          (id) => {
            selected = id;
            show('demo');
          },
        );
        break;
      case 'demo':
        // The demo follows the preferred mode, so challenge shows its own.
        demo = createDemo(
          selected,
          () => {
            show('scenarios');
          },
          { challenge: progress.load().lastMode === 'challenge' },
        );
        content = demo.element;
        break;
      case 'replay': {
        const result = session.result;
        if (!result) return;
        replay = createReplay(result, () => {
          show('results');
        });
        content = replay.element;
        break;
      }
      case 'mode': {
        content = screen('menu.mode');
        for (const mode of MODES) {
          const choice = button(mode, () => {
            session.loadScenario(selected, mode);
            progress.setLastMode(mode);
            saved = false;
            show('driving');
          });
          choice.setAttribute(
            'aria-pressed',
            String(progress.load().lastMode === mode),
          );
          if (progress.load().lastMode === mode)
            choice.dataset.preferred = 'true';
          content.append(choice);
          if (mode === 'challenge') {
            const description = document.createElement('p');
            description.id = 'challenge-description';
            description.textContent = t('menu.challengeDescription');
            choice.setAttribute('aria-describedby', description.id);
            content.append(description);
          }
        }
        content.append(
          button('menu.back', () => {
            show('scenarios');
          }),
        );
        break;
      }
      case 'pause':
        content = createPause({
          resume: () => {
            show('driving');
          },
          restart: () => {
            session.restart();
            saved = false;
            show('driving');
          },
          settings: () => {
            settingsBack = 'pause';
            show('settings');
          },
          quit: () => {
            show('menu');
          },
        });
        break;
      case 'results': {
        const result = session.result;
        if (!result) return;
        content = createResults(result, {
          replay: () => {
            show('replay');
          },
          retry: () => {
            session.restart();
            saved = false;
            show('driving');
          },
          back: () => {
            show('scenarios');
          },
        });
        if (feedback) content.append(feedback);
        break;
      }
      case 'settings':
        content = createSettings(progress, () => {
          show(settingsBack);
        });
        break;
      case 'driving': {
        if (focus)
          (drivingFocus?.isConnected
            ? drivingFocus
            : hud.querySelector('button')
          )?.focus();
        drivingFocus = null;
        return;
      }
    }
    element.append(content);
    if (focus)
      (
        content.querySelector<HTMLElement>('[data-preferred]') ??
        content.querySelector<HTMLElement>('button, select')
      )?.focus();
  };
  const action = (action: Action): void => {
    if (
      action === 'mirrorUp' ||
      action === 'mirrorDown' ||
      action === 'mirrorReset'
    ) {
      if (current === 'driving' && session.view === 'first-person')
        progress.setMirrorTilt(applyMirrorTilt(action, progress.mirrorTilt));
      return;
    }
    if (action === 'toggleView' && current === 'driving') session.toggleView();
    if (action === 'pause') {
      if (current === 'driving') show('pause');
      else if (current === 'pause') show('driving');
    }
    if (
      action === 'restart' &&
      (current === 'driving' || current === 'pause' || current === 'results')
    ) {
      session.restart();
      saved = false;
      show('driving');
    }
  };
  const keydown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyR' && !event.repeat && current === 'pause') {
      event.preventDefault();
      action('restart');
    }
    if (event.code === 'Escape' && !event.repeat && current !== 'driving') {
      event.preventDefault();
      if (current === 'pause') action('pause');
      else if (current === 'settings') show(settingsBack);
      else if (current === 'mode') show('scenarios');
      else if (current === 'scenarios') show('menu');
      else if (current === 'replay') show('results');
      else if (current === 'results' || current === 'demo') show('scenarios');
    }
    if (event.code === 'Tab' && current !== 'driving') {
      const controls = [
        ...element.querySelectorAll<HTMLElement>('button, select, input'),
      ];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };
  window.addEventListener('keydown', keydown);
  const stopLanguage = onLanguageChange(() => {
    if (current !== 'demo' && current !== 'replay') show(current);
  });
  const update = (): void => {
    if (saved || session.outcome === null) return;
    const result = session.result;
    if (current === 'driving' && result) {
      progress.saveBest(session.scenario.id, session.mode, {
        ...result.evaluation,
        date: new Date().toISOString(),
      });
      saved = true;
      show('results');
    }
  };
  // Called after explicit test-hook scenario loads as well as future screen integrations.
  const enterDriving = (): void => {
    saved = false;
    show('driving');
  };
  const dispose = (): void => {
    demo?.dispose();
    replay?.dispose();
    if (feedback) hud.append(feedback);
    stopLanguage();
    window.removeEventListener('keydown', keydown);
    element.remove();
  };
  document.body.append(element);
  show('menu');
  return {
    element,
    action,
    update,
    enterDriving,
    dispose,
    renderDemo: (ctx: CanvasRenderingContext2D): boolean => {
      if (replay) {
        replay.render(ctx);
        return true;
      }
      if (!demo) return false;
      demo.render(ctx);
      return true;
    },
  };
}
