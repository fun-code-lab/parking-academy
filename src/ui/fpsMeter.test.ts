// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { createFpsMeter } from './fpsMeter';

test('reports the average frame rate every half second', () => {
  const meter = createFpsMeter();
  for (let i = 0; i <= 30; i++) meter.frame(i * (1000 / 60));
  expect(meter.element.textContent).toBe('60 FPS');
});
