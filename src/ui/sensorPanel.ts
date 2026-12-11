import { onLanguageChange, t } from '../i18n/i18n';
import { drawSensorBands } from '../render2d/sensors';
import { palette } from '../render2d/palette';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import type { SensorReading } from '../sim/sensors';

const WIDTH = 120;
const HEIGHT = 190;
/** Pixels per metre in the panel. */
const SCALE = 26;

/**
 * Dashboard-style parking sensor display for the first-person view: the car
 * from above, nose up, with every zone drawn and the active ones lit.
 */
export function createSensorPanel() {
  const element = document.createElement('canvas');
  element.className = 'sensor-panel';
  element.dataset.testid = 'sensor-panel';
  element.setAttribute('role', 'img');
  const label = (): void => {
    element.setAttribute('aria-label', t('sensors.panel'));
  };
  label();
  const stopLanguage = onLanguageChange(label);
  const draw = (readings: readonly SensorReading[]): void => {
    const ratio = globalThis.devicePixelRatio || 1;
    const width = Math.round(WIDTH * ratio);
    const height = Math.round(HEIGHT * ratio);
    if (element.width !== width) element.width = width;
    if (element.height !== height) element.height = height;
    const ctx = element.getContext('2d');
    if (!ctx) return;
    const { length, width: carWidth, rearOverhang } = DEFAULT_VEHICLE_CONFIG;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // Car frame to screen: the nose (+x) points up and the car's left (+y)
    // is on the left, centred on the middle of the body.
    const s = SCALE * ratio;
    const middle = length / 2 - rearOverhang;
    ctx.setTransform(0, -s, -s, 0, width / 2, height / 2 + middle * s);
    ctx.fillStyle = palette.player;
    ctx.fillRect(-rearOverhang, -carWidth / 2, length, carWidth);
    ctx.fillStyle = palette.windscreen;
    ctx.fillRect(
      length - rearOverhang - 1.35,
      -carWidth * 0.36,
      0.45,
      carWidth * 0.72,
    );
    drawSensorBands(ctx, readings, true);
  };
  return {
    element,
    draw,
    dispose: (): void => {
      stopLanguage();
      element.remove();
    },
  };
}
