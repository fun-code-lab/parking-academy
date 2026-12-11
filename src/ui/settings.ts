import { getLanguage, setLanguage } from '../i18n/i18n';
import type { Persistence } from '../game/persistence';
import { button, screen } from './menu';
import { t } from '../i18n/i18n';
export function createSettings(
  progress: Persistence,
  onBack: () => void,
): HTMLElement {
  const element = screen('settings.title');
  const label = document.createElement('label');
  label.textContent = t('settings.language');
  const select = document.createElement('select');
  for (const language of ['es', 'en']) {
    const option = document.createElement('option');
    option.value = language;
    option.textContent = t(`language.${language}`);
    select.append(option);
  }
  select.value = getLanguage();
  select.addEventListener('change', () => {
    setLanguage(select.value);
    progress.setLanguage(getLanguage());
  });
  label.append(select);
  const toggles = (['sensors', 'sensorSound', 'collisionSound'] as const).map(
    (key) => {
      const toggle = document.createElement('label');
      toggle.className = 'setting-toggle';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.preference = key;
      box.checked = progress.preferences[key];
      box.addEventListener('change', () => {
        progress.setPreference(key, box.checked);
      });
      const text = document.createElement('span');
      text.textContent = t(`settings.${key}`);
      toggle.append(box, text);
      return toggle;
    },
  );
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  element.append(
    label,
    ...toggles,
    button('settings.reset', () => {
      progress.resetProgress();
      status.textContent = t('settings.resetDone');
    }),
    status,
    button('menu.back', onBack),
  );
  return element;
}
