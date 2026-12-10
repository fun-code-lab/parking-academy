import { corners } from '../sim/math/obb';
import type { Scenario, Rect } from '../sim/scenario/types';
import type { VehicleState } from '../sim/types';
import { fitCamera, type Camera } from './camera';
import { drawCar } from './drawCar';
import { drawWorld } from './drawWorld';
import { palette } from './palette';

export type RenderOverlay = (
  ctx: CanvasRenderingContext2D,
  camera: Camera,
) => void;

/** Include boundary obstacles that may lie just outside the drivable bounds. */
export function sceneBounds(scenario: Scenario): Rect {
  const points = scenario.obstacles.flatMap(corners);
  return {
    minX: Math.min(scenario.bounds.minX, ...points.map((point) => point.x)),
    maxX: Math.max(scenario.bounds.maxX, ...points.map((point) => point.x)),
    minY: Math.min(scenario.bounds.minY, ...points.map((point) => point.y)),
    maxY: Math.max(scenario.bounds.maxY, ...points.map((point) => point.y)),
  };
}

/** Render a frame; overlays receive the same world transform as the world/car. */
export function render(
  ctx: CanvasRenderingContext2D,
  scenario: Scenario,
  state: Readonly<VehicleState>,
  overlays: readonly RenderOverlay[] = [],
): void {
  const canvas = ctx.canvas;
  const ratio = globalThis.devicePixelRatio || 1;
  const size = {
    width: canvas.clientWidth || canvas.width / ratio,
    height: canvas.clientHeight || canvas.height / ratio,
  };
  const width = Math.round(size.width * ratio);
  const height = Math.round(size.height * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const camera = fitCamera(sceneBounds(scenario), size);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = palette.asphalt;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(
    camera.scale * ratio,
    0,
    0,
    -camera.scale * ratio,
    camera.offsetX * ratio,
    camera.offsetY * ratio,
  );
  drawWorld(ctx, scenario);
  drawCar(ctx, state);
  for (const overlay of overlays) {
    ctx.save();
    overlay(ctx, camera);
    ctx.restore();
  }
  ctx.restore();
}
