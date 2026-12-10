import { corners } from '../sim/math/obb';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { carObb } from '../sim/vehicle/kinematics';
import { mirrorScenario } from '../sim/scenario/mirror';
import { perpRevRight } from '../sim/scenario/templates/perpRev';
import { fitCamera, worldToScreen } from './camera';
import { sceneBounds } from './renderer2d';

describe('camera', () => {
  it('fitCamera keeps aspect ratio and centres bounds', () => {
    const bounds = { minX: -4, maxX: 16, minY: 2, maxY: 12 };
    const camera = fitCamera(bounds, { width: 1280, height: 720 });
    const centre = worldToScreen({ x: 6, y: 7 }, camera);
    expect(centre.x).toBeCloseTo(640, 10);
    expect(centre.y).toBeCloseTo(360, 10);
    const a = worldToScreen({ x: 0, y: 0 }, camera);
    const b = worldToScreen({ x: 1, y: 1 }, camera);
    expect(b.x - a.x).toBeCloseTo(a.y - b.y);
    expect(camera.scale).toBeCloseTo(1232 / 20);
  });

  it('worldToScreen flips y', () => {
    const camera = { scale: 10, offsetX: 100, offsetY: 200 };
    expect(worldToScreen({ x: 3, y: 4 }, camera)).toEqual({ x: 130, y: 160 });
    expect(worldToScreen({ x: -3, y: -4 }, camera)).toEqual({ x: 70, y: 240 });
  });

  it.each([
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 720, height: 1280 },
  ])('keeps all scenario geometry visible at $width × $height', (size) => {
    for (const scenario of [perpRevRight, mirrorScenario(perpRevRight)]) {
      const camera = fitCamera(sceneBounds(scenario), size);
      const points = [
        ...corners(carObb(scenario.startPose, DEFAULT_VEHICLE_CONFIG)),
        ...scenario.obstacles.flatMap(corners),
        ...scenario.spots.flatMap((spot) =>
          spot.lines.flatMap((line) => [line.from, line.to]),
        ),
        ...scenario.target.polygon,
      ];
      for (const point of points) {
        const screen = worldToScreen(point, camera);
        expect(screen.x).toBeGreaterThanOrEqual(23.999999);
        expect(screen.x).toBeLessThanOrEqual(size.width - 23.999999);
        expect(screen.y).toBeGreaterThanOrEqual(23.999999);
        expect(screen.y).toBeLessThanOrEqual(size.height - 23.999999);
      }
    }
  });
});
