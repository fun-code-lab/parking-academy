import type { WebGLRenderTarget } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { getScenario } from '../sim/scenario/catalog';
import type { VehicleState } from '../sim/types';

// Headless stand-in for WebGLRenderer that, like the real one, keeps every
// geometry and render-target texture it has seen "uploaded" until its dispose
// event fires (a render target disposes its textures with it).
const uploaded = vi.hoisted(() => ({
  geometries: new Set<object>(),
  textures: new Set<object>(),
}));

vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof import('three')>();
  const track = (
    set: Set<object>,
    item: object & { addEventListener: never },
  ) => {
    if (set.has(item)) return;
    set.add(item);
    (
      item as unknown as import('three').EventDispatcher<{ dispose: object }>
    ).addEventListener('dispose', () => set.delete(item));
  };
  class FakeRenderer {
    private target: WebGLRenderTarget | null = null;
    private width = 0;
    private height = 0;
    constructor(readonly parameters: object) {}
    setPixelRatio(): void {}
    getSize(out: import('three').Vector2) {
      return out.set(this.width, this.height);
    }
    setSize(width: number, height: number): void {
      this.width = width;
      this.height = height;
    }
    getRenderTarget() {
      return this.target;
    }
    setRenderTarget(target: WebGLRenderTarget | null): void {
      this.target = target;
      if (target) track(uploaded.textures, target as never);
    }
    render(scene: import('three').Object3D): void {
      scene.traverse((object) => {
        const { geometry } = object as { geometry?: object };
        if (geometry) track(uploaded.geometries, geometry as never);
      });
    }
    setViewport(): void {}
    setScissor(): void {}
    setScissorTest(): void {}
    dispose(): void {}
  }
  return { ...three, WebGLRenderer: FakeRenderer };
});

afterEach(() => {
  uploaded.geometries.clear();
  uploaded.textures.clear();
});

test('toggling 10 times keeps geometry and texture counts constant', async () => {
  const { Renderer3d } = await import('./renderer3d');
  const scenario = getScenario('perp-rev-right');
  const state: VehicleState = {
    pose: { ...scenario.startPose },
    v: 0,
    delta: 0.2,
    gear: 'R',
  };
  const canvas = {
    clientWidth: 640,
    clientHeight: 360,
    width: 640,
    height: 360,
  };
  const cycle = (): [number, number] => {
    const renderer = new Renderer3d(canvas as HTMLCanvasElement);
    renderer.render(scenario, state);
    renderer.render(scenario, state);
    const counts: [number, number] = [
      uploaded.geometries.size,
      uploaded.textures.size,
    ];
    renderer.dispose();
    expect(uploaded.geometries.size).toBe(0);
    expect(uploaded.textures.size).toBe(0);
    return counts;
  };
  const first = cycle();
  expect(first[0]).toBeGreaterThan(0);
  expect(first[1]).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < 9; i++) expect(cycle()).toEqual(first);
});
