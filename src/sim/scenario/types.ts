import type { GuidanceStep } from '../guidance';
import type { Obb } from '../math/obb';
import type { Vec2 } from '../math/vec2';
import type { Gear, Pose } from '../types';

export interface Rect {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface Obstacle extends Obb {
  readonly kind: 'car' | 'kerb' | 'wall' | 'pole';
}

export interface LineSegment {
  readonly from: Vec2;
  readonly to: Vec2;
}

export interface SpotLines {
  readonly id: string;
  readonly lines: readonly LineSegment[];
}

export interface TargetSpot {
  readonly polygon: readonly Vec2[];
  readonly requiredHeading: number;
  readonly kerbEdge?: LineSegment;
}

export interface Scenario {
  readonly id: string;
  readonly nameKey: string;
  readonly bounds: Rect;
  readonly obstacles: readonly Obstacle[];
  readonly spots: readonly SpotLines[];
  readonly target: TargetSpot;
  readonly startPose: Readonly<Pose>;
  readonly startGear: Gear;
  readonly manoeuvre: 'perpendicular' | 'parallel' | 'angled';
  readonly entry: 'forward' | 'reverse';
  readonly side: 'left' | 'right';
  readonly guidance: readonly GuidanceStep[];
  readonly referenceScriptId: string;
}
