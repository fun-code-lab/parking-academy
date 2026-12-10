import { vi } from 'vitest';

/** Minimal recording Canvas implementation shared by renderer unit tests. */
export function createContextMock(width = 1280, height = 720) {
  const recording = {
    canvas: { width, height, clientWidth: width, clientHeight: height },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    setLineDash: vi.fn(),
  };
  return { recording, ctx: recording as unknown as CanvasRenderingContext2D };
}
