import { t } from '../i18n/i18n';
export function button(key: string, action: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.textContent = t(key);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}
export function screen(key: string): HTMLElement {
  const element = document.createElement('section');
  const heading = document.createElement('h1');
  heading.textContent = t(key);
  element.append(heading);
  return element;
}
export function createMenu(
  onStart: () => void,
  onSettings: () => void,
): HTMLElement {
  const element = screen('app.title');
  element.append(
    button('menu.start', onStart),
    button('settings.title', onSettings),
  );
  return element;
}
