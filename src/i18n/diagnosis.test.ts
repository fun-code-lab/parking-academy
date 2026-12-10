import { DIAGNOSIS_CODES } from '../sim/diagnosis';
import en from './en.json';
import es from './es.json';

it('every diagnosis message exists in Spanish and English with matching placeholders', () => {
  for (const dictionary of [en, es]) {
    expect(
      Object.keys(dictionary)
        .filter((key) => key.startsWith('diag.'))
        .sort(),
    ).toEqual([...DIAGNOSIS_CODES].sort());
  }
  for (const code of DIAGNOSIS_CODES) {
    expect(en[code].trim().length).toBeGreaterThan(0);
    expect(es[code].trim().length).toBeGreaterThan(0);
    expect(es[code]).not.toBe(en[code]);
    expect(es[code].match(/\{\w+\}/g) ?? []).toEqual(
      en[code].match(/\{\w+\}/g) ?? [],
    );
  }
  for (const dictionary of [en, es]) {
    for (const key of [
      'diag.early',
      'diag.late',
      'diag.position.lateral',
    ] as const)
      expect(dictionary[key]).toContain('{distance}');
    for (const key of [
      'diag.collision.forward',
      'diag.collision.reverse',
    ] as const)
      expect(dictionary[key]).toContain('{obstacle}');
    expect(dictionary['diag.position.heading']).toContain('{angle}');
  }
});

it('every obstacle kind has a name in Spanish and English', () => {
  for (const kind of ['car', 'kerb', 'wall', 'pole'] as const) {
    expect(en[`obstacle.${kind}`].trim().length).toBeGreaterThan(0);
    expect(es[`obstacle.${kind}`]).not.toBe(en[`obstacle.${kind}`]);
  }
});
