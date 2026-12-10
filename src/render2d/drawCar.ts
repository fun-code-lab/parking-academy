import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from '../sim/config';
import type { VehicleState } from '../sim/types';
import { palette } from './palette';

/** Draw in world coordinates: +x is the nose, origin is the rear axle. */
export function drawCar(
  ctx: CanvasRenderingContext2D,
  state: Readonly<VehicleState>,
  config: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): void {
  ctx.save();
  ctx.translate(state.pose.x, state.pose.y);
  ctx.rotate(state.pose.theta);
  ctx.fillStyle = palette.player;
  ctx.strokeStyle = palette.carOutline;
  ctx.lineWidth = 0.04;
  ctx.fillRect(
    -config.rearOverhang,
    -config.width / 2,
    config.length,
    config.width,
  );
  ctx.strokeRect(
    -config.rearOverhang,
    -config.width / 2,
    config.length,
    config.width,
  );
  ctx.fillStyle = palette.windscreen;
  ctx.fillRect(
    config.wheelbase - 0.5,
    -config.width * 0.36,
    0.45,
    config.width * 0.72,
  );

  ctx.fillStyle = palette.wheel;
  for (const axle of [0, config.wheelbase]) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(axle, side * (config.width / 2 - 0.1));
      ctx.rotate(axle === 0 ? 0 : state.delta);
      ctx.fillRect(-0.3, -0.13, 0.6, 0.26);
      ctx.restore();
    }
  }
  ctx.restore();
}
