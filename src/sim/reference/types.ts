import type { Vec2 } from '../math/vec2';
import type { ParkingCheck } from '../parking';
import type { InputFrame, Pose, VehicleState } from '../types';

export type KeyEventType =
  'GEAR_R' | 'GEAR_D' | 'START_TURN' | 'COUNTER_STEER' | 'STRAIGHTEN' | 'STOP';

export interface ScriptSegment {
  readonly ticks: number;
  readonly input: Readonly<Partial<InputFrame>>;
  readonly event?: { readonly type: KeyEventType; readonly captionKey: string };
}

export interface ReferenceScript {
  /** Side-qualified scenario identifier. */
  readonly id: string;
  readonly segments: readonly ScriptSegment[];
}

export interface KeyEvent {
  readonly type: KeyEventType;
  readonly captionKey: string;
  /** Completed ticks before the segment's first input, starting at zero. */
  readonly tick: number;
  readonly pose: Readonly<Pose>;
}

export interface TrajectoryPoint {
  readonly rear: Vec2;
  readonly front: Vec2;
  readonly state: VehicleState;
}

export interface ScriptResult {
  readonly frames: readonly InputFrame[];
  /** Index is the completed tick; includes the starting state at index zero. */
  readonly trajectory: readonly TrajectoryPoint[];
  readonly events: readonly KeyEvent[];
  /** ParkingTracker's latched success over the full replay. */
  readonly parked: boolean;
  readonly collisions: number;
  /** Instantaneous check at the final trajectory state. */
  readonly parkingCheck: ParkingCheck;
}
