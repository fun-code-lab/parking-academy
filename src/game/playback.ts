import { TICK_DT } from '../sim/simulation';

/** A wall-time cursor over fixed-step states, independent of simulation input. */
export class Playback<T> {
  private position = 0;
  playing = true;
  speed: 0.5 | 1 | 2 = 1;
  constructor(readonly states: readonly T[]) {
    if (states.length === 0) throw new RangeError('Playback requires states');
  }
  get tick(): number {
    return Math.floor(this.position + 1e-9);
  }
  get lastTick(): number {
    return this.states.length - 1;
  }
  get state(): T {
    return this.states[this.tick] as T;
  }
  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new RangeError('Invalid elapsed time');
    if (!this.playing) return;
    this.position = Math.min(
      this.lastTick,
      this.position + (seconds * this.speed) / TICK_DT,
    );
    if (this.tick === this.lastTick) this.playing = false;
  }
  seek(tick: number): void {
    if (!Number.isFinite(tick)) throw new RangeError('Invalid tick');
    this.position = Math.max(0, Math.min(this.lastTick, Math.floor(tick)));
  }
  restart(): void {
    this.seek(0);
    this.playing = true;
  }
}
