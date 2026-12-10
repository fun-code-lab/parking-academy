import type { Vec2 } from '../sim/math/vec2';
import type { Rect } from '../sim/scenario/types';

export interface CanvasSize {
  readonly width: number;
  readonly height: number;
}

export interface Camera {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Fit in CSS pixels, with a small margin around the fixed scenario bounds. */
export function fitCamera(bounds: Rect, size: CanvasSize): Camera {
  const padding = Math.min(24, size.width / 4, size.height / 4);
  const scale = Math.min(
    (size.width - 2 * padding) / (bounds.maxX - bounds.minX),
    (size.height - 2 * padding) / (bounds.maxY - bounds.minY),
  );
  return {
    scale,
    offsetX: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
    offsetY: size.height / 2 + ((bounds.minY + bounds.maxY) / 2) * scale,
  };
}

export function worldToScreen(point: Vec2, camera: Camera): Vec2 {
  return {
    x: camera.offsetX + point.x * camera.scale,
    y: camera.offsetY - point.y * camera.scale,
  };
}
