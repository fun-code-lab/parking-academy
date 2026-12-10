import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import { evaluateParking, ParkingTracker, type ParkedEvent } from '../parking';
import type { TrajectoryPoint } from '../reference/types';
import type { Scenario } from '../scenario/types';
import {
  Simulation,
  type SimEvent,
  type SimulationConfig,
  type StepResult,
} from '../simulation';
import type { InputFrame, VehicleState } from '../types';
import { frontAxle } from '../vehicle/kinematics';

export interface RecorderOptions {
  readonly centerAllowed?: boolean;
  readonly config?: SimulationConfig;
  readonly initialState?: VehicleState;
}

export interface AttemptRecord {
  readonly scenario: Scenario;
  readonly config: SimulationConfig;
  readonly centerAllowed: boolean;
  readonly initialState: VehicleState;
  readonly frames: readonly InputFrame[];
  /** Includes the initial state at index zero; subsequent indices are completed ticks. */
  readonly trajectory: readonly TrajectoryPoint[];
  readonly events: readonly (SimEvent | ParkedEvent)[];
}

/** Records completed ticks only. Pausing and ending attempts belong to the caller. */
export class AttemptRecorder {
  private readonly data: {
    scenario: Scenario;
    config: SimulationConfig;
    centerAllowed: boolean;
    initialState: VehicleState;
    frames: InputFrame[];
    trajectory: TrajectoryPoint[];
    events: (SimEvent | ParkedEvent)[];
  };
  readonly simulation: Simulation;
  private readonly tracker = new ParkingTracker();

  constructor(scenario: Scenario, options: RecorderOptions = {}) {
    const config = options.config ?? {
      vehicle: DEFAULT_VEHICLE_CONFIG,
      physics: DEFAULT_PHYSICS_CONFIG,
    };
    const initialState = options.initialState ?? {
      pose: scenario.startPose,
      gear: scenario.startGear,
      v: 0,
      delta: 0,
    };
    this.data = structuredClone({
      scenario,
      config,
      initialState,
      centerAllowed: options.centerAllowed ?? false,
      frames: [],
      trajectory: [],
      events: [],
    });
    this.simulation = new Simulation(this.data.config, this.data.initialState, {
      centerAllowed: this.data.centerAllowed,
      obstacles: this.data.scenario.obstacles,
    });
    this.appendState(this.simulation.state);
  }

  private appendState(state: VehicleState): void {
    this.data.trajectory.push({
      rear: { x: state.pose.x, y: state.pose.y },
      front: frontAxle(state.pose, this.data.config.vehicle.wheelbase),
      state: structuredClone(state),
    });
  }

  step(input: Readonly<InputFrame>): StepResult {
    const frame = { ...input };
    const result = this.simulation.step(frame);
    this.data.frames.push(frame);
    this.appendState(result.state);
    const parking = this.tracker.update(
      evaluateParking(this.data.scenario, result.state, result.inContact, {
        vehicle: this.data.config.vehicle,
      }),
    );
    this.data.events.push(
      ...result.events.map((event) => ({ ...event })),
      ...parking.events,
    );
    return result;
  }

  /** Detached snapshot, safe to retain while recording continues. */
  get record(): AttemptRecord {
    return structuredClone(this.data);
  }

  get parked(): boolean {
    return this.data.events.some((event) => event.type === 'PARKED');
  }
}

/** Replay inputs, recomputing states and events rather than trusting cached data. */
export function replayAttempt(record: AttemptRecord): AttemptRecord {
  const recorder = new AttemptRecorder(record.scenario, {
    config: record.config,
    initialState: record.initialState,
    centerAllowed: record.centerAllowed,
  });
  for (const frame of record.frames) recorder.step(frame);
  return recorder.record;
}
