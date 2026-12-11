// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { CollisionSound } from './collisionSound';

function fakeAudio() {
  const started = vi.fn();
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const node = () => ({
    connect: (next: unknown) => next,
    start: started,
    stop: vi.fn(),
    gain: param(),
    frequency: param(),
  });
  const context = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createBuffer: (_: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource: node,
    createBiquadFilter: node,
    createGain: node,
    createOscillator: node,
    close: vi.fn(),
  };
  const factory = vi.fn(() => context as unknown as AudioContext);
  return { started, factory };
}

test('each new collision plays once: crunch and body together', () => {
  const { started, factory } = fakeAudio();
  const sound = new CollisionSound(factory);
  sound.update(0, true);
  expect(factory).not.toHaveBeenCalled();
  sound.update(1, true);
  sound.update(1, true);
  expect(started).toHaveBeenCalledTimes(2);
  sound.update(2, true);
  expect(started).toHaveBeenCalledTimes(4);
  // A restart resets the count; the next hit sounds again.
  sound.update(0, true);
  sound.update(1, true);
  expect(started).toHaveBeenCalledTimes(6);
  expect(factory).toHaveBeenCalledTimes(1);
  sound.dispose();
});

test('muted collisions are not played later', () => {
  const { started, factory } = fakeAudio();
  const sound = new CollisionSound(factory);
  sound.update(1, false);
  sound.update(1, true);
  expect(started).not.toHaveBeenCalled();
});

test('a browser without audio stays silent', () => {
  const sound = new CollisionSound(() => {
    throw new Error('no audio');
  });
  expect(() => {
    sound.update(1, true);
  }).not.toThrow();
});
