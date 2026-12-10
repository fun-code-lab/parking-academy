import { button, screen } from './menu';
export function createPause(actions: {
  resume: () => void;
  restart: () => void;
  settings: () => void;
  quit: () => void;
}): HTMLElement {
  const element = screen('pause');
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', element.textContent);
  element.append(
    button('resume', actions.resume),
    button('restart', actions.restart),
    button('settings.title', actions.settings),
    button('menu.quit', actions.quit),
  );
  return element;
}
