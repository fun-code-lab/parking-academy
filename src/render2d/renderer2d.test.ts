import { vi } from 'vitest';
import type { Scenario } from '../sim/scenario/types';
import { listScenarios } from '../sim/scenario/catalog';
import { perpRevRight } from '../sim/scenario/templates/perpRev';
import { fitCamera } from './camera';
import { createContextMock } from './contextMock';
import { palette } from './palette';
import { render, sceneBounds } from './renderer2d';

const state = {
  pose: { x: 1.5, y: 1.5, theta: 0 },
  v: 0,
  delta: 0.4,
  gear: 'D' as const,
};

afterEach(() => vi.unstubAllGlobals());

describe('renderer2d', () => {
  it('renders every obstacle once', () => {
    const scenario: Scenario = {
      ...perpRevRight,
      obstacles: ['car', 'kerb', 'wall', 'pole'].map((kind, index) => ({
        id: `obstacle-${String(index)}`,
        kind: kind as Scenario['obstacles'][number]['kind'],
        cx: index * 2,
        cy: -2,
        halfL: 1,
        halfW: 0.5,
        theta: index * 0.2,
      })),
    };
    const before = structuredClone(scenario);
    const { ctx, recording } = createContextMock();
    const fills: { color: string; args: number[] }[] = [];
    recording.fillRect.mockImplementation((...args: number[]) => {
      fills.push({ color: recording.fillStyle, args });
    });
    render(ctx, scenario, state);
    for (const color of [
      palette.parkedCar,
      palette.kerb,
      palette.wall,
      palette.pole,
    ]) {
      expect(fills.filter((fill) => fill.color === color)).toEqual([
        { color, args: [-1, -0.5, 2, 1] },
      ]);
    }
    for (const obstacle of scenario.obstacles) {
      expect(
        recording.translate.mock.calls.filter(
          ([x, y]) => x === obstacle.cx && y === obstacle.cy,
        ),
      ).toHaveLength(1);
    }
    // Both the parked car and the player have a windscreen marking.
    expect(
      fills.filter((fill) => fill.color === palette.windscreen),
    ).toHaveLength(2);
    expect(scenario).toEqual(before);
    expect(recording.save.mock.calls).toHaveLength(
      recording.restore.mock.calls.length,
    );
  });

  it('a pavement is drawn behind every kerb', () => {
    let kerbs = 0;
    for (const scenario of listScenarios()) {
      const { ctx, recording } = createContextMock();
      const fills: { color: string; x: number; y: number; args: number[] }[] =
        [];
      let at = { x: 0, y: 0 };
      recording.translate.mockImplementation((x: number, y: number) => {
        at = { x, y };
      });
      recording.fillRect.mockImplementation((...args: number[]) => {
        fills.push({ color: recording.fillStyle, ...at, args });
      });
      render(ctx, scenario, state);
      const slabs = fills.filter((fill) => fill.color === palette.pavement);
      const expected = scenario.obstacles.filter((o) => o.kind === 'kerb');
      expect(slabs, scenario.id).toHaveLength(expected.length);
      for (const [index, kerb] of expected.entries()) {
        kerbs++;
        const slab = slabs[index];
        if (!slab) throw new Error('Missing pavement');
        const [, y = 0, length = 0, width = 0] = slab.args;
        expect(length).toBeCloseTo(2 * kerb.halfL);
        expect(width).toBeGreaterThan(1);
        // Touches the kerb on the side away from the parking area.
        const away = Math.sign(
          kerb.cy - (scenario.bounds.minY + scenario.bounds.maxY) / 2,
        );
        expect(slab.x).toBeCloseTo(kerb.cx);
        expect(slab.y).toBeCloseTo(kerb.cy + away * (kerb.halfW - y));
        // The kerb is painted over the pavement, not under it.
        expect(fills.indexOf(slab)).toBeLessThan(
          fills.findIndex((fill) => fill.color === palette.kerb),
        );
      }
    }
    expect(kerbs).toBe(listScenarios().length);
  });

  it('draws white spot lines and a patterned target', () => {
    const { ctx, recording } = createContextMock();
    const strokes: string[] = [];
    recording.stroke.mockImplementation(() => {
      strokes.push(recording.strokeStyle);
    });
    render(ctx, perpRevRight, state);
    expect(strokes).toEqual([palette.spotLine, palette.target, palette.target]);
    expect(recording.setLineDash.mock.calls).toEqual([
      [[]],
      [[0.3, 0.18]],
      [[]],
    ]);
    expect(recording.clip).toHaveBeenCalledTimes(1);
    for (const spot of perpRevRight.spots) {
      for (const line of spot.lines) {
        expect(recording.moveTo).toHaveBeenCalledWith(line.from.x, line.from.y);
        expect(recording.lineTo).toHaveBeenCalledWith(line.to.x, line.to.y);
      }
    }
  });

  it.each([1, 1.5, 2])(
    'handles devicePixelRatio %s without accumulating transforms',
    (ratio) => {
      vi.stubGlobal('devicePixelRatio', ratio);
      const { ctx, recording } = createContextMock();
      render(ctx, perpRevRight, state);
      render(ctx, perpRevRight, state);
      expect(recording.canvas.width).toBe(1280 * ratio);
      expect(recording.canvas.height).toBe(720 * ratio);
      const camera = fitCamera(sceneBounds(perpRevRight), {
        width: 1280,
        height: 720,
      });
      expect(recording.setTransform.mock.calls).toEqual([
        [1, 0, 0, 1, 0, 0],
        [
          camera.scale * ratio,
          0,
          0,
          -camera.scale * ratio,
          camera.offsetX * ratio,
          camera.offsetY * ratio,
        ],
        [1, 0, 0, 1, 0, 0],
        [
          camera.scale * ratio,
          0,
          0,
          -camera.scale * ratio,
          camera.offsetX * ratio,
          camera.offsetY * ratio,
        ],
      ]);
    },
  );

  it('fits a resized canvas and keeps the camera independent of the player', () => {
    const { ctx, recording } = createContextMock();
    render(ctx, perpRevRight, state);
    const first = recording.setTransform.mock.calls[1];
    render(ctx, perpRevRight, { ...state, pose: { x: 20, y: 30, theta: 1 } });
    expect(recording.setTransform.mock.calls[3]).toEqual(first);
    recording.canvas.clientWidth = 1920;
    recording.canvas.clientHeight = 1080;
    render(ctx, perpRevRight, state);
    expect(recording.canvas.width).toBe(1920);
    expect(recording.canvas.height).toBe(1080);
    expect(recording.setTransform.mock.calls[5]).not.toEqual(first);
  });

  it('invokes optional overlays after the car with the world camera', () => {
    const { ctx, recording } = createContextMock();
    const overlay = vi.fn(() => {
      expect(recording.fillRect).toHaveBeenCalled();
    });
    render(ctx, perpRevRight, state, [overlay]);
    expect(overlay).toHaveBeenCalledWith(
      ctx,
      fitCamera(sceneBounds(perpRevRight), { width: 1280, height: 720 }),
    );
  });
});
