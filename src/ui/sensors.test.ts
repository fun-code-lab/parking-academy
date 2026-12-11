// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Persistence } from '../game/persistence';
import { setLanguage } from '../i18n/i18n';
import { createContextMock } from '../render2d/contextMock';
import { drawSensorBands, SENSOR_COLORS } from '../render2d/sensors';
import type { SensorReading } from '../sim/sensors';
import { createSensorPanel } from './sensorPanel';
import { createSettings } from './settings';
import { BEEP_INTERVALS, SensorBeeper } from './sensorSound';

afterEach(() => {
  setLanguage('es');
  localStorage.clear();
});

const reading = (
  end: SensorReading['end'],
  zone: SensorReading['zone'],
  level: SensorReading['level'],
): SensorReading => ({ end, zone, level, distance: level ? 1 : null });

describe('sensor bands', () => {
  it('draw only lit zones on the map and every zone on the panel', () => {
    const readings = [
      reading('front', 'innerLeft', 0),
      reading('rear', 'outerRight', 3),
    ];
    const map = createContextMock();
    const fills: string[] = [];
    Object.assign(map.recording, {
      fill: vi.fn(() => fills.push(map.recording.fillStyle)),
    });
    drawSensorBands(map.ctx, readings, false);
    expect(fills).toEqual([SENSOR_COLORS[3]]);
    fills.length = 0;
    drawSensorBands(map.ctx, readings, true);
    expect(fills).toEqual([SENSOR_COLORS[0], SENSOR_COLORS[3]]);
  });

  it('put rear-left bands behind the car on its left', () => {
    const { recording, ctx } = createContextMock();
    Object.assign(recording, { fill: vi.fn() });
    drawSensorBands(ctx, [reading('rear', 'outerLeft', 1)], false);
    const points = [
      ...recording.moveTo.mock.calls,
      ...recording.lineTo.mock.calls,
    ];
    expect(points.every(([x]) => x < 0)).toBe(true);
    expect(points.every(([, y]) => y > 0)).toBe(true);
  });
});

describe('sensor panel', () => {
  it('has a translated accessible name', () => {
    const panel = createSensorPanel();
    setLanguage('en');
    expect(panel.element.getAttribute('aria-label')).toBe('Parking sensors');
    setLanguage('es');
    expect(panel.element.getAttribute('aria-label')).toBe(
      'Sensores de aparcamiento',
    );
    panel.dispose();
  });
});

describe('settings', () => {
  it('turn the sensors and their sound on and off', () => {
    const store = new Persistence();
    const element = createSettings(store, () => {});
    const box = (key: string) => {
      const input = element.querySelector<HTMLInputElement>(
        `[data-preference="${key}"]`,
      );
      if (!input) throw new Error(`${key} missing`);
      return input;
    };
    expect(box('sensors').checked).toBe(true);
    expect(box('sensorSound').checked).toBe(true);
    box('sensorSound').checked = false;
    box('sensorSound').dispatchEvent(new Event('change'));
    expect(new Persistence().preferences.sensorSound).toBe(false);
    expect(box('sensors').closest('label')?.textContent).toContain(
      'Sensores de aparcamiento',
    );
  });
});

function fakeAudio() {
  const events: [string, number, number][] = [];
  const gain = {
    value: 0,
    setValueAtTime: (value: number, time: number) => {
      events.push(['set', value, time]);
    },
    cancelScheduledValues: (time: number) => {
      events.push(['cancel', 0, time]);
    },
  };
  const node = () => ({ connect: (next: unknown) => next });
  const context = {
    currentTime: 0,
    state: 'running',
    destination: {},
    createOscillator: () => ({
      ...node(),
      type: '',
      frequency: { value: 0 },
      start: vi.fn(),
    }),
    createGain: () => ({ ...node(), gain }),
    close: vi.fn(() => Promise.resolve()),
  };
  return { context, events, factory: () => context as unknown as AudioContext };
}

describe('sensor sound', () => {
  it('stays silent and creates no audio while nothing is near', () => {
    const factory = vi.fn(() => null);
    new SensorBeeper(factory).update(0);
    expect(factory).not.toHaveBeenCalled();
  });

  it('beeps at the interval of each level and holds a tone at level 3', () => {
    const { context, events, factory } = fakeAudio();
    const beeper = new SensorBeeper(factory);
    beeper.update(1);
    const beeps = () =>
      events.filter(([kind, value]) => kind === 'set' && value > 0).length;
    expect(beeps()).toBe(1);
    context.currentTime = BEEP_INTERVALS[1] / 2;
    beeper.update(1);
    expect(beeps()).toBe(1);
    context.currentTime = BEEP_INTERVALS[1];
    beeper.update(1);
    expect(beeps()).toBe(2);
    beeper.update(3);
    expect(events.at(-1)).toEqual(['set', 0.12, BEEP_INTERVALS[1]]);
    beeper.update(0);
    expect(events.at(-1)).toEqual(['set', 0, BEEP_INTERVALS[1]]);
    beeper.dispose();
    expect(context.close).toHaveBeenCalled();
  });

  it('does nothing when the browser has no audio', () => {
    const beeper = new SensorBeeper(() => {
      throw new Error('no audio');
    });
    expect(() => {
      beeper.update(2);
    }).not.toThrow();
  });
});
