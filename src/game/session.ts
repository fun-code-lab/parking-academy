import { computeMetrics, type AttemptMetrics } from '../sim/attempt/metrics';
import { AttemptRecorder, type AttemptRecord } from '../sim/attempt/recorder';
import { diagnose, type Diagnosis } from '../sim/diagnosis';
import { evaluate, type Evaluation } from '../sim/evaluation';
import { GuidanceEngine, type GuidanceResult } from '../sim/guidance';
import { evaluateParking } from '../sim/parking';
import { readParkingSensors, type SensorReading } from '../sim/sensors';
import { getReferenceScript } from '../sim/reference/registry';
import { runScript } from '../sim/reference/runner';
import type { ScriptResult } from '../sim/reference/types';
import { getScenario } from '../sim/scenario/catalog';
import type { Scenario } from '../sim/scenario/types';
import { TICK_DT, type Simulation } from '../sim/simulation';
import type { InputFrame, VehicleState } from '../sim/types';
import {
  MINIMAP_ALLOWED,
  MODE_RULES,
  SENSORS_ALLOWED,
  type Mode,
  type ModeRules,
  type View,
} from './modes';

export type { Mode, View } from './modes';

export interface AttemptResult {
  readonly mode: Mode;
  readonly evaluation: Evaluation;
  readonly diagnosis: readonly Diagnosis[];
  readonly record: AttemptRecord;
  readonly metrics: AttemptMetrics;
  readonly referenceMetrics: AttemptMetrics;
}

export class Session {
  scenario!: Scenario;
  mode!: Mode;
  paused = false;
  /** Player preference from Settings; exam mode hides the sensors anyway. */
  sensorsEnabled = true;
  /** Display preference; it survives restarts and scenario loads. */
  view: View = 'top-down';
  collisions = 0;
  parked = false;
  /** Raw geometry feedback remains available even when a mode hides its warning. */
  invadesNeighbour = false;
  private warningUntilTick = 0;
  private recorder!: AttemptRecorder;
  private reference!: ScriptResult;
  private referenceMetrics!: AttemptMetrics;
  private guidanceEngine: GuidanceEngine | null = null;
  private currentGuidance: GuidanceResult | null = null;
  private completedResult: AttemptResult | null = null;

  constructor(id = 'perp-rev-right', mode: Mode = 'guided') {
    this.loadScenario(id, mode);
  }
  get simulation(): Simulation {
    return this.recorder.simulation;
  }
  /** Borrowed reference data for rendering; consumers must not mutate it. */
  get referenceGuide(): Pick<ScriptResult, 'trajectory' | 'events'> {
    return this.reference;
  }
  get rules(): Readonly<ModeRules> {
    return MODE_RULES[this.mode];
  }
  /** FR-22: a top-down minimap accompanies the first-person view, except in exam. */
  get minimapVisible(): boolean {
    return this.view === 'first-person' && MINIMAP_ALLOWED[this.mode];
  }
  /** Parking sensor readings, or null when the mode or the player turns them off. */
  get parkingSensors(): readonly SensorReading[] | null {
    if (!this.sensorsEnabled || !SENSORS_ALLOWED[this.mode]) return null;
    return readParkingSensors(
      this.scenario.obstacles,
      this.simulation.state.pose,
    );
  }
  toggleView(): void {
    this.view = this.view === 'top-down' ? 'first-person' : 'top-down';
  }
  get result(): AttemptResult | null {
    return this.completedResult ? structuredClone(this.completedResult) : null;
  }
  get guidance(): GuidanceResult | null {
    return this.currentGuidance ? structuredClone(this.currentGuidance) : null;
  }
  get hintKey(): string | null {
    return this.currentGuidance?.hintKey ?? null;
  }
  get outcome(): Evaluation['outcome'] | null {
    return this.completedResult?.evaluation.outcome ?? null;
  }
  get collisionWarning(): boolean {
    return (
      this.rules.collisionWarning &&
      this.simulation.tick < this.warningUntilTick
    );
  }
  get invasionWarning(): boolean {
    return this.rules.invasionWarning && this.invadesNeighbour;
  }
  get elapsed(): number {
    return this.simulation.tick * TICK_DT;
  }
  loadScenario(id: string, mode: Mode): void {
    const scenario = getScenario(id, { challenge: mode === 'challenge' });
    const reference = runScript(
      scenario,
      getReferenceScript(scenario.referenceScriptId),
    );
    const recorder = new AttemptRecorder(scenario, { centerAllowed: true });
    for (const frame of reference.frames) recorder.step(frame);
    this.scenario = scenario;
    this.mode = mode;
    this.reference = reference;
    this.referenceMetrics = computeMetrics(recorder.record);
    this.restart();
  }
  restart(): void {
    this.startAttempt();
  }
  private startAttempt(initialState?: VehicleState): void {
    this.recorder = new AttemptRecorder(this.scenario, {
      centerAllowed: this.rules.centerKey,
      initialState,
    });
    this.paused = false;
    this.collisions = 0;
    this.parked = false;
    this.invadesNeighbour = evaluateParking(
      this.scenario,
      this.simulation.state,
      false,
    ).invadesNeighbour;
    this.warningUntilTick = 0;
    this.completedResult = null;
    this.guidanceEngine = this.rules.hints
      ? new GuidanceEngine(this.scenario, this.reference)
      : null;
    this.currentGuidance =
      this.guidanceEngine?.update(this.simulation.state) ?? null;
  }
  /** Test fixture injection starts a fresh, replayable attempt at the supplied state. */
  setVehicleState(state: VehicleState): void {
    this.startAttempt(state);
  }
  togglePause(): void {
    if (!this.completedResult) this.paused = !this.paused;
  }
  /** Giving up is allowed while paused and cannot overwrite a completed result. */
  finish(): void {
    if (!this.completedResult) this.endAttempt(false);
  }
  private endAttempt(parked: boolean): void {
    this.parked = parked;
    const record = this.recorder.record;
    const metrics = computeMetrics(record);
    this.completedResult = {
      mode: this.mode,
      record,
      metrics,
      referenceMetrics: this.referenceMetrics,
      evaluation: evaluate(metrics, this.referenceMetrics, this.mode, parked),
      diagnosis: diagnose(record, this.reference, this.scenario),
    };
    this.currentGuidance = null;
  }
  step(input: InputFrame): void {
    if (this.paused || this.completedResult) return;
    const result = this.recorder.step(input);
    for (const event of result.events) {
      if (event.type === 'COLLISION') {
        this.collisions++;
        this.warningUntilTick = this.simulation.tick + 90;
      }
    }
    this.invadesNeighbour = evaluateParking(
      this.scenario,
      result.state,
      result.inContact,
    ).invadesNeighbour;
    this.currentGuidance = this.guidanceEngine?.update(result.state) ?? null;
    // Timeout wins if the parking hold completes on the deadline tick.
    if (this.rules.timeLimit !== null && this.elapsed >= this.rules.timeLimit) {
      this.endAttempt(false);
    } else if (this.recorder.parked) {
      this.endAttempt(true);
    }
  }
}
