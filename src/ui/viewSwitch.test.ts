// @vitest-environment happy-dom
import { Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { Session } from '../game/session';
import { createDriverCamera } from '../render3d/driverCamera';
import { createMirrors } from '../render3d/mirrors';
import {
  createViewSwitch,
  panelScale,
  SIDE_MIRROR_BOTTOM_SHARE,
  type FirstPersonRenderer,
} from './viewSwitch';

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

test('the bottom panels shrink so they never reach the side mirrors', () => {
  expect(panelScale(0)).toBe(1);
  expect(panelScale(600)).toBe(1);
  for (const height of [240, 300, 360, 420]) {
    const scale = panelScale(height);
    expect(scale).toBeLessThan(1);
    // Panel top, from the top of the view, stays below the mirrors.
    expect(height - 16 - 194 * scale).toBeGreaterThanOrEqual(
      height * SIDE_MIRROR_BOTTOM_SHARE - 1e-9,
    );
  }
});

test('the assumed mirror position matches where the mirrors really are', () => {
  const camera = createDriverCamera(1);
  const mirrors = createMirrors();
  camera.add(mirrors.group);
  camera.updateMatrixWorld(true);
  for (const mirror of mirrors.mirrors.filter((m) => m.name !== 'interior')) {
    // Bottom of the pane plus its 1 cm frame, projected onto the screen.
    mirror.pane.geometry.computeBoundingBox();
    const bottom = mirror.pane.geometry.boundingBox?.min.y ?? 0;
    const point = mirror.pane.localToWorld(new Vector3(0, bottom - 0.01, 0));
    const share = (1 - point.project(camera).y) / 2;
    expect(share).toBeLessThanOrEqual(SIDE_MIRROR_BOTTOM_SHARE);
    expect(share).toBeGreaterThan(SIDE_MIRROR_BOTTOM_SHARE - 0.03);
  }
  mirrors.dispose();
});

test('the mirror tilt control sets the saved tilt and follows the driver view', async () => {
  const renderer = {
    render: vi.fn(),
    dispose: vi.fn(),
    setMirrorTilt: vi.fn(),
  };
  const { session, view } = setup(() => Promise.resolve(renderer));
  const control = () => document.querySelector('.mirror-tilt');
  session.toggleView();
  view.render(true);
  await Promise.resolve();
  session.loadScenario('perp-rev-right', 'exam');
  session.view = 'first-person';
  view.render(true);
  const press = (action: string) => {
    const button = control()?.querySelector<HTMLButtonElement>(
      `button[data-action="${action}"]`,
    );
    if (!button) throw new Error(`missing ${action}`);
    expect(button.getAttribute('aria-label')).toBeTruthy();
    button.click();
    view.render(true);
    return renderer.setMirrorTilt.mock.lastCall?.[0] as unknown;
  };
  expect(press('mirrorDown')).toBe(-13);
  expect(press('mirrorUp')).toBe(-10);
  expect(press('mirrorUp')).toBe(-7);
  expect(press('mirrorReset')).toBe(-10);
  view.render(false);
  expect(control()).toBeNull();
  view.dispose();
});
