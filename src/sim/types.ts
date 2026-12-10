export type Gear = 'D' | 'R';

/** Rear-axle centre in metres; counter-clockwise heading in radians. */
export interface Pose {
  x: number;
  y: number;
  theta: number;
}

export interface InputFrame {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  brake: boolean;
  center: boolean;
}

export interface VehicleState {
  pose: Pose;
  v: number;
  delta: number;
  gear: Gear;
}
