// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { maxSensorLevel } from '../sim/sensors';
import { Persistence, PREFERENCES_KEY, STORAGE_KEY } from './persistence';
import { Session } from './session';

// Reversed into the bay: the back kerb is 0.4 m behind the bumper.
const parked = {
  pose: { x: 0, y: -3.85, theta: Math.PI / 2 },
  gear: 'R' as const,
  v: 0,
  delta: 0,
};

beforeEach(() => {
  localStorage.clear();
});

describe('session parking sensors', () => {
  it.each(['guided', 'practice'] as const)(
    'read obstacles in %s mode',
    (mode) => {
      const session = new Session('perp-rev-right', mode);
      session.setVehicleState(parked);
      const readings = session.parkingSensors;
      expect(readings).toHaveLength(8);
      expect(maxSensorLevel(readings ?? [], 'rear')).toBe(2);
      expect(maxSensorLevel(readings ?? [], 'front')).toBe(0);
    },
  );

  it('are off in exam mode and when the player turns them off', () => {
    expect(new Session('perp-rev-right', 'exam').parkingSensors).toBeNull();
    const session = new Session('perp-rev-right', 'practice');
    session.sensorsEnabled = false;
    expect(session.parkingSensors).toBeNull();
  });
});

describe('preferences', () => {
  it('default to sensors and sound on', () => {
    expect(new Persistence().preferences).toEqual({
      sensors: true,
      sensorSound: true,
      collisionSound: true,
      minimap: true,
    });
  });

  it('are saved, survive a progress reset and ignore bad values', () => {
    const store = new Persistence();
    store.setPreference('sensorSound', false);
    store.resetProgress();
    expect(new Persistence().preferences).toEqual({
      sensors: true,
      sensorSound: false,
      collisionSound: true,
      minimap: true,
    });
    localStorage.setItem(
      PREFERENCES_KEY,
      '{"sensors":"no","sensorSound":false}',
    );
    expect(new Persistence().preferences.sensors).toBe(true);
    localStorage.setItem(PREFERENCES_KEY, '{broken');
    expect(new Persistence().preferences.sensorSound).toBe(true);
  });

  it('do not change the saved progress format', () => {
    new Persistence().setPreference('sensors', false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
