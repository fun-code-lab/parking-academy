import en from './en.json';
import es from './es.json';
import { getReferenceScript } from '../sim/reference/registry';

it.each([
  ['perp-rev', 'ref.perpRev.'],
  ['perp-fwd', 'ref.perpFwd.'],
  ['par-rev', 'ref.parRev.'],
  ['ang-fwd', 'ref.angFwd.'],
  ['ang-rev', 'ref.angRev.'],
])(
  '%s captions exist in Spanish and English for both sides',
  (prefix, namespace) => {
    const english: Readonly<Record<string, string>> = en;
    const spanish: Readonly<Record<string, string>> = es;
    const keys = new Set<string>();
    for (const side of ['right', 'left']) {
      for (const segment of getReferenceScript(`${prefix}-${side}`).segments) {
        if (!segment.event) continue;
        const key = segment.event.captionKey;
        keys.add(key);
        expect(english[key]?.trim().length).toBeGreaterThan(0);
        expect(spanish[key]?.trim().length).toBeGreaterThan(0);
        expect(english[key]).not.toBe(spanish[key]);
      }
    }
    for (const dictionary of [english, spanish]) {
      expect(
        Object.keys(dictionary)
          .filter((key) => key.startsWith(namespace))
          .sort(),
      ).toEqual([...keys].sort());
    }
  },
);

it.each([
  ['perp-rev', 'ref.perpRevChallenge.'],
  ['perp-fwd', 'ref.perpFwdChallenge.'],
  ['par-rev', 'ref.parRevChallenge.'],
  ['ang-fwd', 'ref.angFwdChallenge.'],
  ['ang-rev', 'ref.angRevChallenge.'],
])(
  '%s challenge captions exist in Spanish and English for both sides',
  (prefix, namespace) => {
    const english: Readonly<Record<string, string>> = en;
    const spanish: Readonly<Record<string, string>> = es;
    const keys = new Set<string>();
    for (const side of ['right', 'left']) {
      const script = getReferenceScript(`${prefix}-challenge-${side}`);
      for (const segment of script.segments) {
        if (!segment.event) continue;
        const key = segment.event.captionKey;
        keys.add(key);
        expect(english[key]?.trim().length).toBeGreaterThan(0);
        expect(spanish[key]?.trim().length).toBeGreaterThan(0);
        expect(english[key]).not.toBe(spanish[key]);
      }
    }
    // Challenge-only captions are all used; shared ones belong to the normal set.
    for (const dictionary of [english, spanish]) {
      for (const key of Object.keys(dictionary).filter((item) =>
        item.startsWith(namespace),
      )) {
        expect(keys.has(key), key).toBe(true);
      }
    }
  },
);
