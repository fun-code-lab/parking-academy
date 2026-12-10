import { expect, test } from 'vitest';
import { MODE_RULES } from './modes';

test('rules table matches FR-12/13/14', () => {
  expect(MODE_RULES).toEqual({
    guided: {
      hints: true,
      ghost: true,
      referencePath: true,
      centerKey: true,
      invasionWarning: true,
      collisionWarning: true,
      timeLimit: null,
    },
    practice: {
      hints: false,
      ghost: false,
      referencePath: false,
      centerKey: false,
      invasionWarning: true,
      collisionWarning: true,
      timeLimit: null,
    },
    exam: {
      hints: false,
      ghost: false,
      referencePath: false,
      centerKey: false,
      invasionWarning: false,
      collisionWarning: true,
      timeLimit: 300,
    },
  });
  expect(Object.isFrozen(MODE_RULES)).toBe(true);
  for (const rules of Object.values(MODE_RULES))
    expect(Object.isFrozen(rules)).toBe(true);
});
