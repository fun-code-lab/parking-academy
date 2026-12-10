import en from './en.json';
import es from './es.json';
import { listScenarios } from '../sim/scenario/catalog';

it('every guidance and corrective hint has matching, real Spanish and English text', () => {
  const used = new Set(
    listScenarios().flatMap((scenario) =>
      scenario.guidance.map((step) => step.hintKey),
    ),
  );
  used.add('hint.corrective.overshoot');
  used.add('hint.corrective.path');
  used.add('hint.corrective.short');
  used.add('hint.corrective.crooked');
  const english: Readonly<Record<string, string>> = en;
  const spanish: Readonly<Record<string, string>> = es;
  for (const dictionary of [english, spanish]) {
    expect(
      Object.keys(dictionary)
        .filter((key) => key.startsWith('hint.'))
        .sort(),
    ).toEqual([...used].sort());
    for (const key of used)
      expect(dictionary[key]?.trim().length).toBeGreaterThan(0);
  }
  for (const key of used) expect(english[key]).not.toBe(spanish[key]);
});
