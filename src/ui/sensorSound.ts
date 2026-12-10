import type { SensorLevel } from '../sim/sensors';

/** Seconds between beeps for levels 1 and 2; level 3 is a steady tone. */
export const BEEP_INTERVALS: Readonly<Record<1 | 2, number>> = Object.freeze({
  1: 0.6,
  2: 0.3,
});
const BEEP_LENGTH = 0.07;
const VOLUME = 0.12;
const PITCH = 1100;

type AudioFactory = () => AudioContext | null;

const defaultFactory: AudioFactory = () =>
  typeof AudioContext === 'undefined' ? null : new AudioContext();

/**
 * Beeps faster as the car gets closer, generated in the browser so the game
 * stays offline. The audio context is created on the first beep, after the
 * player has pressed a key, which browsers require before playing sound.
 */
export class SensorBeeper {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextBeep = 0;
  private level: SensorLevel = 0;

  constructor(private readonly factory: AudioFactory = defaultFactory) {}

  /** Call once per frame with the level that should sound now. */
  update(level: SensorLevel): void {
    if (level === 0 && this.level === 0) return;
    const audio = this.ensure();
    if (!audio || !this.gain) return;
    const now = audio.currentTime;
    const gain = this.gain.gain;
    if (level !== this.level) {
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level === 3 ? VOLUME : 0, now);
      this.nextBeep = now;
      this.level = level;
    }
    if ((level === 1 || level === 2) && now >= this.nextBeep) {
      gain.setValueAtTime(VOLUME, now);
      gain.setValueAtTime(0, now + BEEP_LENGTH);
      this.nextBeep = now + BEEP_INTERVALS[level];
    }
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
    this.gain = null;
    this.level = 0;
  }

  private ensure(): AudioContext | null {
    if (!this.context) {
      try {
        this.context = this.factory();
      } catch {
        this.context = null;
      }
      if (!this.context) return null;
      const oscillator = this.context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = PITCH;
      this.gain = this.context.createGain();
      this.gain.gain.value = 0;
      oscillator.connect(this.gain).connect(this.context.destination);
      oscillator.start();
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }
}
