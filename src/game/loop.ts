import { TICK_DT } from '../sim/simulation';
import type { Action, KeyboardInput } from './input';
import type { Session } from './session';

/** Discard excess wall time so a stalled tab never builds a tick backlog. */
export class GameLoop {
  private previous: number | undefined;
  private accumulator = 0;
  private manual = false;
  private frameId: number | undefined;
  constructor(
    private readonly session: Session,
    private readonly input: Pick<KeyboardInput, 'sample' | 'consumeActions'>,
    private readonly render: () => void,
    private readonly onAction?: (action: Action) => void,
  ) {}
  resetClock(): void {
    this.previous = undefined;
    this.accumulator = 0;
  }
  setManualClock(on: boolean): void {
    this.manual = on;
    this.resetClock();
  }
  private processActions(): void {
    const actions = this.input.consumeActions();
    for (const action of actions) {
      if (this.onAction) {
        this.onAction(action);
        continue;
      }
      if (action === 'pause') this.session.togglePause();
      if (action === 'restart') this.session.restart();
      if (action === 'toggleView') this.session.toggleView();
    }
    // View and mirror actions must not drop simulation time.
    if (actions.some((action) => action === 'pause' || action === 'restart'))
      this.resetClock();
  }
  frame(timestamp: number): void {
    this.processActions();
    const elapsed =
      this.previous === undefined
        ? 0
        : Math.max(0, (timestamp - this.previous) / 1000);
    this.previous = timestamp;
    if (this.manual || this.session.paused) {
      this.accumulator = 0;
    } else {
      this.accumulator += Math.min(elapsed, 5 * TICK_DT);
      const ticks = Math.min(
        5,
        Math.floor((this.accumulator + 1e-12) / TICK_DT),
      );
      for (let i = 0; i < ticks; i++) this.session.step(this.input.sample());
      this.accumulator = Math.max(0, this.accumulator - ticks * TICK_DT);
    }
    this.render();
  }
  stepTicks(n: number): void {
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError('Tick count must be a non-negative safe integer');
    this.processActions();
    for (let i = 0; i < n && !this.session.paused; i++)
      this.session.step(this.input.sample());
    this.render();
  }
  start(): void {
    if (this.frameId !== undefined) return;
    const animate = (timestamp: number): void => {
      this.frame(timestamp);
      this.frameId = requestAnimationFrame(animate);
    };
    this.frameId = requestAnimationFrame(animate);
  }
  stop(): void {
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
    this.frameId = undefined;
    this.resetClock();
  }
}
