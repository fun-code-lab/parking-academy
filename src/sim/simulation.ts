import {
  DEFAULT_PHYSICS_CONFIG,
  type PhysicsConfig,
  type VehicleConfig,
} from './config';
import { CollisionWorld, hasSeparated } from './collision';
import type { Obstacle } from './scenario/types';
import type { Gear, InputFrame, VehicleState } from './types';
import { carObb, integratePose } from './vehicle/kinematics';
import { updateLongitudinal } from './vehicle/longitudinal';
import { updateSteering } from './vehicle/steering';

export const TICK_DT = DEFAULT_PHYSICS_CONFIG.tick;

export interface SimulationConfig {
  readonly vehicle: VehicleConfig;
  readonly physics: PhysicsConfig;
}

export interface SimulationOptions {
  readonly centerAllowed: boolean;
  readonly obstacles?: readonly Obstacle[];
}

interface GearChangedEvent {
  readonly type: 'GEAR_CHANGED';
  /** Completed step number, starting at 1. */
  readonly tick: number;
  readonly gear: Gear;
}

interface CollisionEvent {
  readonly type: 'COLLISION';
  readonly tick: number;
  readonly obstacleId: string;
  readonly gear: Gear;
}

export type SimEvent = GearChangedEvent | CollisionEvent;

export interface StepResult {
  readonly state: VehicleState;
  readonly events: readonly SimEvent[];
  readonly inContact: boolean;
}

function copyState(state: VehicleState): VehicleState {
  return { ...state, pose: { ...state.pose } };
}

/** Fixed-rate simulation, independent of rendering and wall-clock time. */
export class Simulation {
  private currentState: VehicleState;
  private currentTick = 0;
  private readonly config: SimulationConfig;
  private readonly centerAllowed: boolean;
  private readonly collisionWorld: CollisionWorld;
  private readonly contacts = new Map<string, Obstacle>();

  constructor(
    config: SimulationConfig,
    initial: VehicleState,
    options: SimulationOptions,
  ) {
    this.config = {
      vehicle: { ...config.vehicle },
      physics: { ...config.physics },
    };
    this.centerAllowed = options.centerAllowed;
    this.collisionWorld = new CollisionWorld(options.obstacles ?? []);
    this.currentState = copyState(initial);
  }

  get state(): VehicleState {
    return copyState(this.currentState);
  }

  get tick(): number {
    return this.currentTick;
  }

  get inContact(): boolean {
    return this.contacts.size > 0;
  }

  step(input: Readonly<InputFrame>): StepResult {
    const previous = this.currentState;
    const delta = updateSteering(
      previous.delta,
      input,
      TICK_DT,
      this.config.vehicle,
      this.centerAllowed,
    );
    const { v, gear, gearChanged } = updateLongitudinal(
      previous,
      input,
      TICK_DT,
      this.config.physics,
    );
    const candidatePose = integratePose(
      previous.pose,
      v,
      delta,
      TICK_DT,
      this.config.vehicle.wheelbase,
    );
    const hits = this.collisionWorld.hits(
      carObb(candidatePose, this.config.vehicle),
    );
    const pose = hits.length > 0 ? previous.pose : candidatePose;
    this.currentState = {
      pose,
      v: hits.length > 0 ? 0 : v,
      delta,
      gear,
    };
    this.currentTick++;
    const events: SimEvent[] = gearChanged
      ? [{ type: 'GEAR_CHANGED', tick: this.currentTick, gear }]
      : [];
    if (hits.length === 0 && this.inContact) {
      const previousBox = carObb(previous.pose, this.config.vehicle);
      const currentBox = carObb(pose, this.config.vehicle);
      for (const [id, obstacle] of this.contacts) {
        if (hasSeparated(previousBox, currentBox, obstacle)) {
          this.contacts.delete(id);
        }
      }
    }
    for (const obstacle of hits) {
      if (!this.contacts.has(obstacle.id)) {
        events.push({
          type: 'COLLISION',
          tick: this.currentTick,
          obstacleId: obstacle.id,
          gear,
        });
        this.contacts.set(obstacle.id, obstacle);
      }
    }
    return {
      state: this.state,
      events,
      inContact: this.inContact,
    };
  }

  reset(initial: VehicleState): void {
    this.currentState = copyState(initial);
    this.currentTick = 0;
    this.contacts.clear();
  }
}
