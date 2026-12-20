import type { AttemptResult } from '../game/session';
import type { AttemptMetrics } from '../sim/attempt/metrics';
import type { Diagnosis } from '../sim/diagnosis';
import { t } from '../i18n/i18n';
import { button, screen } from './menu';

export function createResults(
  result: AttemptResult,
  actions: { retry: () => void; back: () => void; replay?: () => void },
): HTMLElement {
  const element = screen('results.title');
  // Diagnoses identify obstacles by id; the player needs to read what it was.
  const readable = (params: Diagnosis['params']): Diagnosis['params'] => {
    const hit = result.record.scenario.obstacles.find(
      (obstacle) => obstacle.id === params.obstacle,
    );
    return hit ? { ...params, obstacle: t(`obstacle.${hit.kind}`) } : params;
  };
  const outcome = document.createElement('h2');
  outcome.textContent = t(`outcome.${result.evaluation.outcome}`);
  const score = document.createElement('p');
  score.textContent = t('results.score', {
    score: result.evaluation.score.toFixed(1),
  });
  const mode = document.createElement('p');
  mode.dataset.resultMode = result.mode;
  mode.textContent = t('results.mode', { mode: t(result.mode) });
  const encouragement = document.createElement('p');
  encouragement.textContent = t('results.encouragement');
  const table = document.createElement('table');
  const header = document.createElement('tr');
  for (const key of [
    'results.metric',
    'results.attempt',
    'results.reference',
  ]) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = t(key);
    header.append(cell);
  }
  const head = document.createElement('thead');
  head.append(header);
  const body = document.createElement('tbody');
  const metrics: [keyof AttemptMetrics, string, (value: number) => string][] = [
    ['collisions', 'collisions', String],
    ['directionChanges', 'results.directionChanges', String],
    [
      'seconds',
      'timer',
      (value) => t('results.seconds', { value: value.toFixed(1) }),
    ],
    [
      'lateralOffset',
      'results.lateralOffset',
      (value) => t('results.metres', { value: value.toFixed(2) }),
    ],
    [
      'headingError',
      'results.headingError',
      (value) =>
        t('results.degrees', { value: ((value * 180) / Math.PI).toFixed(1) }),
    ],
  ];
  for (const [key, label, format] of metrics) {
    const row = document.createElement('tr');
    row.dataset.metric = key;
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = t(label);
    row.append(name);
    for (const source of [result.metrics, result.referenceMetrics]) {
      const cell = document.createElement('td');
      cell.textContent = format(source[key] as number);
      row.append(cell);
    }
    body.append(row);
  }
  table.append(head, body);
  const diagnosis = document.createElement('ul');
  diagnosis.dataset.diagnosis = '';
  const messages = result.diagnosis.length
    ? result.diagnosis.slice(0, 3)
    : [{ code: 'diag.clean', params: {} }];
  for (const message of messages) {
    const item = document.createElement('li');
    item.textContent = t(message.code, readable(message.params));
    diagnosis.append(item);
  }
  const replay = button('results.replay', actions.replay ?? (() => {}));
  replay.disabled = !actions.replay;
  element.append(
    outcome,
    mode,
    score,
    encouragement,
    table,
    diagnosis,
    button('results.retry', actions.retry),
    replay,
    button('menu.back', actions.back),
  );
  return element;
}
