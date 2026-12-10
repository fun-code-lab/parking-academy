import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { createContextMock } from './contextMock';
import { drawCar } from './drawCar';

describe('drawCar', () => {
  it.each([-0.5, 0, 0.5])(
    'front wheels are drawn rotated by delta (%s)',
    (delta) => {
      const { ctx, recording } = createContextMock();
      const state = {
        pose: { x: 3, y: 4, theta: 0.7 },
        v: 0,
        delta,
        gear: 'D' as const,
      };
      const before = structuredClone(state);
      drawCar(ctx, state);
      expect(recording.rotate.mock.calls).toEqual([
        [0.7],
        [0],
        [0],
        [delta],
        [delta],
      ]);
      expect(recording.translate.mock.calls).toEqual([
        [3, 4],
        [0, -0.8],
        [0, 0.8],
        [2.6, -0.8],
        [2.6, 0.8],
      ]);
      expect(recording.fillRect).toHaveBeenCalledTimes(6);
      expect(recording.save).toHaveBeenCalledTimes(5);
      expect(recording.restore).toHaveBeenCalledTimes(5);
      expect(state).toEqual(before);
    },
  );

  it('uses the supplied vehicle dimensions relative to the rear axle', () => {
    const { ctx, recording } = createContextMock();
    const config = {
      ...DEFAULT_VEHICLE_CONFIG,
      length: 5,
      width: 2,
      wheelbase: 3,
      rearOverhang: 1,
    };
    drawCar(
      ctx,
      { pose: { x: 0, y: 0, theta: 0 }, v: 0, delta: 0, gear: 'R' },
      config,
    );
    expect(recording.fillRect).toHaveBeenNthCalledWith(1, -1, -1, 5, 2);
    expect(recording.translate).toHaveBeenCalledWith(3, 0.9);
  });
});
