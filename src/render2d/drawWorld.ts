import type { Scenario } from '../sim/scenario/types';
import { palette } from './palette';
import { pavementBehind } from './pavement';

/** Context already has the world-to-screen transform applied. */
export function drawWorld(
  ctx: CanvasRenderingContext2D,
  scenario: Scenario,
): void {
  ctx.save();
  // Painted first, so kerbs, lines and cars stay on top of it.
  for (const kerb of scenario.obstacles) {
    if (kerb.kind !== 'kerb') continue;
    const slab = pavementBehind(kerb, scenario.bounds);
    ctx.save();
    ctx.translate(slab.cx, slab.cy);
    ctx.rotate(slab.theta);
    ctx.fillStyle = palette.pavement;
    ctx.fillRect(-slab.halfL, -slab.halfW, 2 * slab.halfL, 2 * slab.halfW);
    ctx.restore();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = palette.spotLine;
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  for (const spot of scenario.spots) {
    for (const line of spot.lines) {
      ctx.moveTo(line.from.x, line.from.y);
      ctx.lineTo(line.to.x, line.to.y);
    }
  }
  ctx.stroke();

  // Dashed outline and clipped diagonal hatching distinguish the target by shape.
  ctx.save();
  ctx.beginPath();
  scenario.target.polygon.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.strokeStyle = palette.target;
  ctx.lineWidth = 0.1;
  ctx.setLineDash([0.3, 0.18]);
  ctx.stroke();
  ctx.clip();
  ctx.setLineDash([]);
  ctx.lineWidth = 0.025;
  const points = scenario.target.polygon;
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const height = maxY - minY;
  ctx.beginPath();
  for (let x = minX - height; x <= maxX; x += 0.5) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x + height, maxY);
  }
  ctx.stroke();
  ctx.restore();

  for (const obstacle of scenario.obstacles) {
    ctx.save();
    ctx.translate(obstacle.cx, obstacle.cy);
    ctx.rotate(obstacle.theta);
    ctx.fillStyle =
      obstacle.kind === 'car' ? palette.parkedCar : palette[obstacle.kind];
    ctx.fillRect(
      -obstacle.halfL,
      -obstacle.halfW,
      2 * obstacle.halfL,
      2 * obstacle.halfW,
    );
    if (obstacle.kind === 'car') {
      ctx.fillStyle = palette.windscreen;
      ctx.fillRect(
        obstacle.halfL * 0.45,
        -obstacle.halfW * 0.72,
        obstacle.halfL * 0.2,
        obstacle.halfW * 1.44,
      );
    }
    ctx.restore();
  }
  ctx.restore();
}
