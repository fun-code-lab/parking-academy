import { expect, it } from 'vitest';
import { TICK_DT } from '../sim/simulation';
import { Playback } from './playback';
it('advances ticks according to speed', () => {
  for (const speed of [0.5, 1, 2] as const) {
    const playback = new Playback(
      Array.from({ length: 121 }, (_, tick) => tick),
    );
    playback.speed = speed;
    playback.advance(30 * TICK_DT);
    expect(playback.tick).toBe(30 * speed);
    playback.playing = false;
    playback.advance(1);
    expect(playback.tick).toBe(30 * speed);
    playback.playing = true;
    playback.advance(100);
    expect(playback.tick).toBe(120);
    expect(playback.playing).toBe(false);
    playback.restart();
    expect(playback.tick).toBe(0);
    expect(playback.playing).toBe(true);
  }
});
it('seek renders the state at that tick', () => {
  const states = [{ pose: 0 }, { pose: 1 }, { pose: 2 }];
  const playback = new Playback(states);
  playback.seek(1);
  expect(playback.state).toBe(states[1]);
  playback.seek(100);
  expect(playback.state).toBe(states[2]);
  playback.seek(-1);
  expect(playback.state).toBe(states[0]);
  playback.advance(TICK_DT / 2);
  expect(playback.tick).toBe(0);
  playback.advance(TICK_DT / 2);
  expect(playback.tick).toBe(1);
  expect(() => {
    playback.seek(NaN);
  }).toThrow(RangeError);
  expect(() => {
    playback.advance(-1);
  }).toThrow(RangeError);
  expect(() => new Playback([])).toThrow(RangeError);
});
