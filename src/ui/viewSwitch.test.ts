// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { Session } from '../game/session';
import { createViewSwitch, type FirstPersonRenderer } from './viewSwitch';

function setup(loader: () => Promise<FirstPersonRenderer>) {
  document.body.replaceChildren();
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const session = new Session();
  const unavailable = vi.fn();
  const view = createViewSwitch(session, canvas, () => [], unavailable, loader);
  return { canvas, session, unavailable, view };
}

test('loads the 3D renderer only on the first switch and swaps canvases', async () => {
  const renderer = { render: vi.fn(), dispose: vi.fn() };
  const loader = vi.fn(() => Promise.resolve(renderer));
  const { canvas, session, view } = setup(loader);
  expect(view.render(true)).toBe(false);
  expect(loader).not.toHaveBeenCalled();
  // The top-down page keeps exactly one canvas.
  expect(document.querySelectorAll('canvas')).toHaveLength(1);

  session.toggleView();
  // While Three.js loads the caller keeps drawing the top-down view.
  expect(view.render(true)).toBe(false);
  expect(view.render(true)).toBe(false);
  expect(loader).toHaveBeenCalledOnce();
  await Promise.resolve();
  expect(view.loaded).toBe(true);

  expect(view.render(true)).toBe(true);
  expect(renderer.render).toHaveBeenCalledWith(
    session.scenario,
    session.simulation.state,
  );
  expect(canvas.style.display).toBe('none');
  expect(view.canvas.isConnected).toBe(true);
  expect(view.minimap.isConnected).toBe(true);

  session.loadScenario('perp-rev-right', 'exam');
  expect(view.render(true)).toBe(true);
  expect(view.canvas.isConnected).toBe(true);
  expect(view.minimap.isConnected).toBe(false);

  // Demo and replay screens take the 2D canvas back.
  expect(view.render(false)).toBe(false);
  expect(canvas.style.display).toBe('');
  expect(document.querySelectorAll('canvas')).toHaveLength(1);

  session.toggleView();
  expect(view.render(true)).toBe(false);
  expect(loader).toHaveBeenCalledOnce();
  view.dispose();
  expect(renderer.dispose).toHaveBeenCalledOnce();
  expect(view.canvas.isConnected).toBe(false);
});

test('falls back to the top-down view when WebGL is unavailable', async () => {
  const error = new Error('no WebGL');
  const { session, unavailable, view } = setup(() => Promise.reject(error));
  session.toggleView();
  expect(view.render(true)).toBe(false);
  await Promise.resolve();
  await Promise.resolve();
  expect(unavailable).toHaveBeenCalledWith(error);
  expect(session.view).toBe('top-down');
  session.toggleView();
  expect(view.render(true)).toBe(false);
  view.dispose();
});

test('reports the mirrors only while the first-person view is shown', async () => {
  const status = [
    { name: 'interior', lastRenderTick: 1 },
    { name: 'left', lastRenderTick: 1 },
    { name: 'right', lastRenderTick: 1 },
  ] as const;
  const renderer = { render: vi.fn(), dispose: vi.fn(), mirrorStatus: status };
  const { session, view } = setup(() => Promise.resolve(renderer));
  expect(view.mirrorsActive).toBe(false);
  session.toggleView();
  view.render(true);
  await Promise.resolve();
  expect(view.mirrorsActive).toBe(false);
  expect(view.render(true)).toBe(true);
  expect(view.mirrorsActive).toBe(status);
  view.render(false);
  expect(view.mirrorsActive).toBe(false);
  view.dispose();
});

test('reports the rear camera only while the first-person view shows it', async () => {
  const renderer = {
    render: vi.fn(),
    dispose: vi.fn(),
    rearCameraVisible: true,
  };
  const { session, view } = setup(() => Promise.resolve(renderer));
  expect(view.rearCameraVisible).toBe(false);
  session.toggleView();
  view.render(true);
  await Promise.resolve();
  expect(view.rearCameraVisible).toBe(false);
  expect(view.render(true)).toBe(true);
  expect(view.rearCameraVisible).toBe(true);
  renderer.rearCameraVisible = false;
  expect(view.rearCameraVisible).toBe(false);
  renderer.rearCameraVisible = true;
  view.render(false);
  expect(view.rearCameraVisible).toBe(false);
  view.dispose();
});

test('releases the 3D resources on leaving the view and rebuilds them on return', async () => {
  const loader = vi.fn(() =>
    Promise.resolve({ render: vi.fn(), dispose: vi.fn() }),
  );
  const { session, view } = setup(loader);
  for (let i = 0; i < 3; i++) {
    session.toggleView();
    view.render(true);
    await Promise.resolve();
    expect(view.render(true)).toBe(true);
    session.toggleView();
    expect(view.render(true)).toBe(false);
    expect(view.loaded).toBe(false);
  }
  expect(loader).toHaveBeenCalledTimes(3);
  view.dispose();
});
