import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from '../sim/config';
import type { SensorLevel, SensorReading, SensorZone } from '../sim/sensors';
import type { Pose } from '../sim/types';

export const SENSOR_COLORS: Readonly<Record<SensorLevel, string>> =
  Object.freeze({
    0: 'rgba(200, 205, 210, 0.35)',
    1: '#ffd23f',
    2: '#ff8c1a',
    3: '#ff3b30',
  });

/** Angular span of each zone in degrees, measured from the nose (+y is left). */
const ZONE_ANGLES: Readonly<Record<SensorZone, readonly [number, number]>> = {
  outerLeft: [33, 64],
  innerLeft: [1.5, 31],
  innerRight: [-31, -1.5],
  outerRight: [-64, -33],
};
/** Arc centre distance inside the bumper, and band radii around it (metres). */
const CENTRE_INSET = 1;
const INNER_RADIUS = 1.12;
const OUTER_RADIUS = 1.38;
const SAMPLES = 8;

/**
 * Draw the sensor bands in the car frame (origin at the rear axle, +x to
 * the nose, +y to the left), the same frame the car is drawn in. Idle zones
 * are drawn only when `showIdle` is set, so the top-down view stays clean.
 */
export function drawSensorBands(
  ctx: CanvasRenderingContext2D,
  readings: readonly SensorReading[],
  showIdle: boolean,
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): void {
  const nose = vehicle.length - vehicle.rearOverhang;
  const back = -vehicle.rearOverhang;
  for (const reading of readings) {
    if (reading.level === 0 && !showIdle) continue;
    const front = reading.end === 'front';
    const centre = front ? nose - CENTRE_INSET : back + CENTRE_INSET;
    const [from, to] = ZONE_ANGLES[reading.zone];
    const point = (degrees: number, radius: number) => {
      // The rear arcs face backwards, so left stays on the car's left.
      const angle = ((front ? degrees : 180 - degrees) * Math.PI) / 180;
      return {
        x: centre + radius * Math.cos(angle),
        y: radius * Math.sin(angle),
      };
    };
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i++) {
      const p = point(from + ((to - from) * i) / SAMPLES, OUTER_RADIUS);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let i = SAMPLES; i >= 0; i--) {
      const p = point(from + ((to - from) * i) / SAMPLES, INNER_RADIUS);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = SENSOR_COLORS[reading.level];
    ctx.fill();
  }
}

/** Top-down overlay: the active bands around the car, in world coordinates. */
export function drawParkingSensors(
  ctx: CanvasRenderingContext2D,
  pose: Readonly<Pose>,
  readings: readonly SensorReading[],
): void {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.theta);
  drawSensorBands(ctx, readings, false);
  ctx.restore();
}
