// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  Persistence,
  MIRROR_TILT_KEY,
  STORAGE_KEY,
  MODES,
} from './persistence';
const result = {
  outcome: 'CORRECT' as const,
  score: 90,
  date: '2026-12-09T12:00:00.000Z',
};
beforeEach(() => {
  localStorage.clear();
});
describe('persistence', () => {
  it('saves and loads best results per scenario and mode', () => {
    const store = new Persistence();
    store.setLanguage('en');
    store.setLastMode('exam');
    for (const id of ['perp-rev-right', 'par-rev-left'])
      for (const mode of MODES) store.saveBest(id, mode, result);
    expect(new Persistence().load()).toEqual({
      language: 'en',
      lastMode: 'exam',
      best: {
        'perp-rev-right': {
          guided: result,
          practice: result,
          exam: result,
          challenge: result,
        },
        'par-rev-left': {
          guided: result,
          practice: result,
          exam: result,
          challenge: result,
        },
      },
    });
  });
  it('keeps the higher score only', () => {
    const store = new Persistence();
    store.saveBest('perp-rev-right', 'guided', result);
    store.saveBest('perp-rev-right', 'guided', { ...result, score: 80 });
    store.saveBest('perp-rev-right', 'guided', {
      ...result,
      date: '2026-12-10',
      score: 90,
    });
    expect(store.load().best['perp-rev-right']?.guided).toEqual(result);
    store.saveBest('perp-rev-right', 'guided', { ...result, score: 95 });
    expect(new Persistence().load().best['perp-rev-right']?.guided?.score).toBe(
      95,
    );
  });
  it('corrupt JSON is ignored', () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    expect(new Persistence().load().best).toEqual({});
  });
  it.each([
    null,
    [],
    { language: 'fr', lastMode: 'exam', best: {} },
    { language: 'es', lastMode: 'bad', best: {} },
    { language: 'es', lastMode: 'guided', best: { unknown: {} } },
    ...[NaN, -1, 101, '90'].map((score) => ({
      language: 'en',
      lastMode: 'guided',
      best: { 'perp-rev-right': { guided: { ...result, score } } },
    })),
    {
      language: 'en',
      lastMode: 'guided',
      best: { 'perp-rev-right': { guided: { ...result, date: 'invalid' } } },
    },
  ])('ignores invalid schemas %j', (data) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    expect(new Persistence().load()).toEqual({
      language: 'es',
      lastMode: 'guided',
      best: {},
    });
  });
  it('reset clears progress but keeps language', () => {
    const store = new Persistence();
    store.setLanguage('en');
    store.setLastMode('exam');
    store.saveBest('perp-rev-right', 'guided', result);
    store.resetProgress();
    expect(new Persistence().load()).toEqual({
      language: 'en',
      lastMode: 'guided',
      best: {},
    });
  });
  it('mirror tilt is saved and restored; invalid values fall back to the default', () => {
    expect(new Persistence().mirrorTilt).toBe(-10);
    const store = new Persistence();
    store.setMirrorTilt(-16);
    expect(new Persistence().mirrorTilt).toBe(-16);
    store.resetProgress();
    expect(new Persistence().mirrorTilt).toBe(-16);
    store.setMirrorTilt(0);
    expect(new Persistence().mirrorTilt).toBe(0);
    store.setMirrorTilt(-99);
    expect(new Persistence().mirrorTilt).toBe(-20);
    for (const raw of ['{broken', 'null', '"-13"', '5', '-21', '{}', '1e999']) {
      localStorage.setItem(MIRROR_TILT_KEY, raw);
      expect(new Persistence().mirrorTilt).toBe(-10);
    }
  });
  it('survives unavailable storage and quota failures', () => {
    const store = new Persistence({
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    });
    store.setLanguage('en');
    store.saveBest('perp-rev-right', 'exam', result);
    expect(store.load().best['perp-rev-right']?.exam).toEqual(result);
    const snapshot = store.load();
    snapshot.language = 'es';
    expect(store.load().language).toBe('en');
  });
});
