// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { Persistence, MODES } from '../game/persistence';
import { setLanguage, t } from '../i18n/i18n';
import { listScenarios } from '../sim/scenario/catalog';
import { createScenarioSelect } from './scenarioSelect';
afterEach(() => {
  localStorage.clear();
  setLanguage('es');
});
it('groups the 10 variants by manoeuvre and shows best results', () => {
  setLanguage('en');
  const store = new Persistence();
  for (const mode of MODES)
    store.saveBest('par-rev-left', mode, {
      outcome: 'CORRECT',
      score: 93,
      date: '2026-12-09',
    });
  let selected = '';
  let back = false;
  const element = createScenarioSelect(
    store,
    (id) => {
      selected = id;
    },
    () => {
      back = true;
    },
  );
  expect(
    [...element.querySelectorAll('[data-manoeuvre]')].map(
      (group) => group.querySelectorAll('button').length,
    ),
  ).toEqual([4, 2, 4]);
  for (const scenario of listScenarios())
    expect(element.textContent).toContain(t(scenario.nameKey));
  for (const mode of MODES)
    expect(element.textContent).toContain(
      `${t(mode)}: Correct \u2014 93/100 (2026-12-09)`,
    );
  expect(element.querySelectorAll('button')).toHaveLength(11);
  element.querySelector('button')?.click();
  expect(selected).toBe('perp-rev-right');
  element.querySelector<HTMLButtonElement>('button:last-child')?.click();
  expect(back).toBe(true);
});
