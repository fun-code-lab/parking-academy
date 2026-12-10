import { MODES, type Persistence } from '../game/persistence';
import { t } from '../i18n/i18n';
import { listScenarios } from '../sim/scenario/catalog';
import { button, screen } from './menu';
export function createScenarioSelect(
  progress: Persistence,
  onSelect: (id: string) => void,
  onBack: () => void,
  onDemo?: (id: string) => void,
): HTMLElement {
  const element = screen('menu.scenarios');
  for (const manoeuvre of ['perpendicular', 'parallel', 'angled'] as const) {
    const group = document.createElement('section');
    group.dataset.manoeuvre = manoeuvre;
    const heading = document.createElement('h2');
    heading.textContent = t(`manoeuvre.${manoeuvre}`);
    group.append(heading);
    for (const scenario of listScenarios().filter(
      (item) => item.manoeuvre === manoeuvre,
    )) {
      const row = document.createElement('div');
      row.append(
        button(scenario.nameKey, () => {
          onSelect(scenario.id);
        }),
      );
      if (onDemo) {
        const watch = button('demo.watch', () => {
          onDemo(scenario.id);
        });
        watch.setAttribute(
          'aria-label',
          t('demo.watchScenario', { scenario: t(scenario.nameKey) }),
        );
        row.append(watch);
      }
      for (const mode of MODES) {
        const result = progress.load().best[scenario.id]?.[mode];
        const best = document.createElement('p');
        best.textContent = result
          ? t('menu.best', {
              mode: t(mode),
              outcome: t(`outcome.${result.outcome}`),
              score: result.score,
              date: result.date,
            })
          : t('menu.noBest', { mode: t(mode) });
        row.append(best);
      }
      group.append(row);
    }
    element.append(group);
  }
  element.append(button('menu.back', onBack));
  return element;
}
