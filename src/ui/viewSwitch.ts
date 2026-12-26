import { applyMirrorTilt, MIRROR_TILT } from '../game/mirrorTilt';
import type { Session } from '../game/session';
import { t } from '../i18n/i18n';
import { render, type RenderOverlay } from '../render2d/renderer2d';
import type { MirrorStatus } from '../render3d/mirrors';
import type { Scenario } from '../sim/scenario/types';
import type { VehicleState } from '../sim/types';
import { createMirrorControl } from './mirrorControl';

export interface FirstPersonRenderer {
  render(scenario: Scenario, state: Readonly<VehicleState>): void;
  dispose(): void;
  /** Present when the renderer draws mirrors: the mirrors and their last frame. */
  readonly mirrorStatus?: readonly MirrorStatus[];
  /** Present when the renderer has a rear camera: whether its overlay is shown. */
  readonly rearCameraVisible?: boolean;
  /** Tilt of the side mirrors in degrees. */
  setMirrorTilt?(degrees: number): void;
  /** Share of the view width left between the side mirrors. */
  readonly sideMirrorGap?: number;
}
/** Where the chosen mirror tilt lives (the saved settings). */
export interface MirrorTiltStore {
  readonly mirrorTilt: number;
  setMirrorTilt(degrees: number): void;
}
function memoryTilt(): MirrorTiltStore {
  let tilt: number = MIRROR_TILT.default;
  return {
    get mirrorTilt() {
      return tilt;
    },
    setMirrorTilt(degrees) {
      tilt = degrees;
    },
  };
}
export type FirstPersonLoader = (
  canvas: HTMLCanvasElement,
) => Promise<FirstPersonRenderer>;

/** Three.js stays out of the 2D bundle: it is fetched on the first switch only. */
const loadThree: FirstPersonLoader = async (canvas) => {
  const module = await import('../render3d/renderer3d');
  return module.createRenderer3d(canvas);
};

/** The side mirrors end this far down the driver view (0 = top). */
export const SIDE_MIRROR_BOTTOM_SHARE = 0.52;
/** Outer height of the tallest bottom panel and its distance to the edge. */
const PANEL_HEIGHT = 194;
const PANEL_MARGIN = 16;
const MIN_PANEL_SCALE = 0.4;

/**
 * Size factor for the minimap and the sensor panel, so that in a short window
 * they stay below the side mirrors instead of covering them.
 */
export function panelScale(viewHeight: number): number {
  if (viewHeight <= 0) return 1;
  const room = viewHeight * (1 - SIDE_MIRROR_BOTTOM_SHARE) - PANEL_MARGIN;
  return Math.min(1, Math.max(MIN_PANEL_SCALE, room / PANEL_HEIGHT));
}

/**
 * Owns the WebGL canvas and the minimap. `render(active)` draws the
 * first-person frame and returns true, or returns false so the caller draws
 * the top-down view (also while Three.js is still loading).
 */
export function createViewSwitch(
  session: Session,
  canvas2d: HTMLCanvasElement,
  overlays: () => readonly RenderOverlay[],
  onUnavailable: (error: unknown) => void,
  loader: FirstPersonLoader = loadThree,
  tilt: MirrorTiltStore = memoryTilt(),
  minimapEnabled: () => boolean = () => true,
) {
  const canvas3d = document.createElement('canvas');
  canvas3d.id = 'game3d';
  canvas3d.style.display = 'block';
  const minimap = document.createElement('canvas');
  minimap.className = 'minimap';
  minimap.setAttribute('role', 'img');
  const mirrorControl = createMirrorControl((action) => {
    tilt.setMirrorTilt(applyMirrorTilt(action, tilt.mirrorTilt));
  });
  let renderer: FirstPersonRenderer | null = null;
  let loading = false;
  let failed = false;
  let disposed = false;
  let shown = false;

  const ensureRenderer = (): void => {
    if (renderer || loading || failed) return;
    loading = true;
    loader(canvas3d).then(
      (loaded) => {
        loading = false;
        if (disposed) loaded.dispose();
        else renderer = loaded;
      },
      (error: unknown) => {
        loading = false;
        failed = true;
        session.view = 'top-down';
        onUnavailable(error);
      },
    );
  };
  // The extra canvases are attached only while shown, so the top-down page
  // keeps a single <canvas>. Inline display overrides `#game { display: block }`.
  const show3d = (on: boolean): void => {
    if (on) {
      canvas2d.style.display = 'none';
      if (!canvas3d.isConnected) canvas2d.after(canvas3d);
    } else {
      canvas2d.style.removeProperty('display');
      canvas3d.remove();
      minimap.remove();
      mirrorControl.element.remove();
    }
  };

  // Leaving the view frees the WebGL resources; the next switch rebuilds them.
  const releaseRenderer = (): void => {
    renderer?.dispose();
    renderer = null;
  };

  const renderView = (active: boolean): boolean => {
    shown = false;
    if (session.view !== 'first-person') releaseRenderer();
    if (!active || session.view !== 'first-person' || failed) {
      show3d(false);
      return false;
    }
    ensureRenderer();
    if (!renderer) {
      show3d(false);
      return false;
    }
    show3d(true);
    shown = true;
    const state = session.simulation.state;
    renderer.setMirrorTilt?.(tilt.mirrorTilt);
    renderer.render(session.scenario, state);
    if (!mirrorControl.element.isConnected)
      canvas3d.after(mirrorControl.element);
    mirrorControl.update(tilt.mirrorTilt);
    // Just below the inner corner of the right mirror, clear of both panels
    // and of the rear camera overlay.
    const view = canvas3d.getBoundingClientRect();
    const gap = renderer.sideMirrorGap ?? 0;
    mirrorControl.place(
      view.left + (view.width * (1 + gap)) / 2,
      view.top + view.height * (SIDE_MIRROR_BOTTOM_SHARE + 0.01),
    );
    // Both panels read this property; see style.css.
    const root = document.documentElement.style;
    const scale = panelScale(canvas3d.clientHeight).toFixed(3);
    if (root.getPropertyValue('--panel-scale') !== scale)
      root.setProperty('--panel-scale', scale);
    if (session.minimapVisible && minimapEnabled()) {
      if (!minimap.isConnected) canvas3d.after(minimap);
      minimap.setAttribute('aria-label', t('minimap'));
      const ctx = minimap.getContext('2d');
      if (ctx) render(ctx, session.scenario, state, overlays());
    } else {
      minimap.remove();
    }
    return true;
  };

  return {
    canvas: canvas3d,
    minimap,
    render: renderView,
    get loaded(): boolean {
      return renderer !== null;
    },
    /** Test hook value: the mirrors while the first-person view is on screen. */
    get mirrorsActive(): false | readonly MirrorStatus[] {
      return (shown && renderer?.mirrorStatus) || false;
    },
    /** Test hook value: the rear camera overlay is on screen (first person, R). */
    get rearCameraVisible(): boolean {
      return shown && renderer?.rearCameraVisible === true;
    },
    dispose: (): void => {
      disposed = true;
      shown = false;
      renderer?.dispose();
      renderer = null;
      canvas3d.remove();
      minimap.remove();
      mirrorControl.dispose();
    },
  };
}
