import type { ModeRules } from '../game/modes';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import type { GuidanceResult } from '../sim/guidance';
import type { ScriptResult } from '../sim/reference/types';
import type { AttemptRecord } from '../sim/attempt/recorder';
import type { AttemptKeyEvent } from '../sim/attempt/metrics';
import type { Pose } from '../sim/types';

/** World-space aids share the renderer's camera; visibility comes only from rules. */
export function drawGuidedOverlays(
  ctx: CanvasRenderingContext2D,
  rules: Readonly<Pick<ModeRules, 'referencePath' | 'ghost'>>,
  reference: Pick<ScriptResult, 'trajectory' | 'events'>,
  guidance: Partial<GuidanceResult> | null,
): void {
  ctx.save();
  if (rules.referencePath) {
    ctx.strokeStyle = 'rgba(188, 230, 255, 0.3)';
    ctx.lineWidth = 0.08;
    ctx.setLineDash([]);
    ctx.beginPath();
    reference.trajectory.forEach(({ rear }, index) => {
      if (index === 0) ctx.moveTo(rear.x, rear.y);
      else ctx.lineTo(rear.x, rear.y);
    });
    ctx.stroke();

    // Crosses mark the reference events independently of the active ghost.
    ctx.strokeStyle = 'rgba(188, 230, 255, 0.65)';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (const { pose } of reference.events) {
      ctx.moveTo(pose.x - 0.18, pose.y);
      ctx.lineTo(pose.x + 0.18, pose.y);
      ctx.moveTo(pose.x, pose.y - 0.18);
      ctx.lineTo(pose.x, pose.y + 0.18);
    }
    ctx.stroke();
  }
  if (rules.ghost && guidance?.ghostPose) {
    const config = DEFAULT_VEHICLE_CONFIG;
    const pose = guidance.ghostPose;
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.theta);
    ctx.strokeStyle = 'rgba(188, 230, 255, 0.8)';
    ctx.lineWidth = 0.06;
    ctx.setLineDash([0.22, 0.14]);
    ctx.strokeRect(
      -config.rearOverhang,
      -config.width / 2,
      config.length,
      config.width,
    );
    // Solid chevron identifies the nose without filling over the player's car.
    ctx.setLineDash([]);
    const nose = config.length - config.rearOverhang;
    ctx.beginPath();
    ctx.moveTo(nose - 0.5, -0.3);
    ctx.lineTo(nose - 0.15, 0);
    ctx.lineTo(nose - 0.5, 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

export const TRACE_COLORS = { front: '#ffcf58', rear: '#60d9ef' } as const;

export const REPLAY_COLORS = {
  attempt: '#ffcf58',
  reference: '#60d9ef',
} as const;

/** Time-aligned reference ghost, complete comparison paths and attempt markers. */
export function drawReplayOverlays(
  ctx: CanvasRenderingContext2D,
  attempt: AttemptRecord,
  reference: ScriptResult,
  tick: number,
  markers: readonly AttemptKeyEvent[],
  diagnoses: readonly { readonly pose: Readonly<Pose> | undefined }[],
): void {
  const ghost =
    reference.trajectory[Math.min(tick, reference.trajectory.length - 1)];
  drawGuidedOverlays(
    ctx,
    { referencePath: false, ghost: true },
    reference,
    ghost ? { ghostPose: ghost.state.pose } : null,
  );
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 0.07;
  for (const [trajectory, color] of [
    [attempt.trajectory, REPLAY_COLORS.attempt],
    [reference.trajectory, REPLAY_COLORS.reference],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    trajectory.forEach(({ rear }, index) => {
      if (index === 0) ctx.moveTo(rear.x, rear.y);
      else ctx.lineTo(rear.x, rear.y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  for (const { pose } of [...markers, ...diagnoses]) {
    if (!pose) continue;
    ctx.moveTo(pose.x - 0.2, pose.y);
    ctx.lineTo(pose.x + 0.2, pose.y);
    ctx.moveTo(pose.x, pose.y - 0.2);
    ctx.lineTo(pose.x, pose.y + 0.2);
  }
  ctx.stroke();
  ctx.restore();
}

/** Accumulated axle paths and reached teaching markers in world coordinates. */
export function drawDemoTraces(
  ctx: CanvasRenderingContext2D,
  reference: Pick<ScriptResult, 'trajectory' | 'events'>,
  tick: number,
): void {
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 0.07;
  for (const axle of ['front', 'rear'] as const) {
    ctx.strokeStyle = TRACE_COLORS[axle];
    ctx.beginPath();
    reference.trajectory.slice(0, tick + 1).forEach((point, index) => {
      const position = point[axle];
      if (index === 0) ctx.moveTo(position.x, position.y);
      else ctx.lineTo(position.x, position.y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  for (const event of reference.events.filter((event) => event.tick <= tick)) {
    ctx.moveTo(event.pose.x - 0.2, event.pose.y);
    ctx.lineTo(event.pose.x + 0.2, event.pose.y);
    ctx.moveTo(event.pose.x, event.pose.y - 0.2);
    ctx.lineTo(event.pose.x, event.pose.y + 0.2);
  }
  ctx.stroke();
  ctx.restore();
}
