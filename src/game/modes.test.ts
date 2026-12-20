import { expect, test } from 'vitest';
import { MINIMAP_ALLOWED, MODE_RULES, SENSORS_ALLOWED } from './modes';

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
    challenge: {
      hints: false,
      ghost: false,
      referencePath: false,
      centerKey: false,
      invasionWarning: true,
      collisionWarning: true,
      timeLimit: null,
    },
  });
  expect(Object.isFrozen(MODE_RULES)).toBe(true);
  for (const rules of Object.values(MODE_RULES))
    expect(Object.isFrozen(rules)).toBe(true);
});

test('challenge rules equal practice rules', () => {
  expect(MODE_RULES.challenge).toEqual(MODE_RULES.practice);
  expect(MINIMAP_ALLOWED.challenge).toBe(MINIMAP_ALLOWED.practice);
  expect(SENSORS_ALLOWED.challenge).toBe(SENSORS_ALLOWED.practice);
});
