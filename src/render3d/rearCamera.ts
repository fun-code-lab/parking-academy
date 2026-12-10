import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from '../sim/config';
import { predictPath } from '../sim/predict';
import type { Pose, VehicleState } from '../sim/types';
import { headingToYaw, worldToThree } from './driverCamera';
import { widthBetweenSideMirrors } from './mirrors';
import { disposeObject } from './scene';

/** Camera on the rear bumper: height in metres, downward pitch in radians. */
export const REAR_CAMERA = Object.freeze({
  height: 0.9,
  pitch: (25 * Math.PI) / 180,
  /** Horizontal field of view in degrees, as rear cameras are specified. */
  horizontalFov: 120,
});
/** Render-target size in pixels (≤ 480×270, NFR-2). */
export const REAR_CAMERA_TARGET = Object.freeze({ width: 480, height: 270 });
/** The guide lines live on this layer, seen by the rear camera only. */
export const REAR_GUIDE_LAYER = 2;
/** Distance lines behind the bumper, in metres, nearest first. */
export const DISTANCE_LINES: readonly number[] = Object.freeze([0.5, 1, 2]);
/** Length of the dynamic rear-corner trajectory lines, in metres. */
export const DYNAMIC_LINE_LENGTH = 3;
const DISTANCE_COLOURS = ['#e53935', '#fbc02d', '#43a047'] as const;
const DYNAMIC_COLOUR = '#ffd600';
/** Lines float just above the painted bay lines to avoid z-fighting. */
const GUIDE_HEIGHT = 0.02;

/** Overlay layout in CSS pixels; see `overlayRect`. */
const OVERLAY_MARGIN = 16;
const OVERLAY_GAP = 24;
/** The interior mirror fills the view above this share of the height. */
const OVERLAY_TOP_SHARE = 0.23;
/** Room the bottom-left minimap takes, mirrored to keep the overlay centred. */
const MINIMAP_RESERVE = Object.freeze({ width: 304, height: 200 });

export function verticalFov(horizontalFov: number, aspect: number): number {
  const half = (horizontalFov * Math.PI) / 360;
  return (360 / Math.PI) * Math.atan(Math.tan(half) / aspect);
}

export interface OverlayRect {
  /** Left edge and bottom edge (WebGL viewport convention), in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Large centred screen, as the driver watches it while reversing: 16:9, below
 * the interior mirror, between the side mirrors and clear of the minimap.
 */
export function overlayRect(
  viewWidth: number,
  viewHeight: number,
): OverlayRect {
  const aspect = REAR_CAMERA_TARGET.width / REAR_CAMERA_TARGET.height;
  const top = viewHeight * OVERLAY_TOP_SHARE;
  let width = Math.min(
    viewWidth * widthBetweenSideMirrors(viewWidth / viewHeight) - OVERLAY_GAP,
    (viewHeight - top - OVERLAY_MARGIN) * aspect,
  );
  const reachesMinimap =
    (viewWidth - width) / 2 < MINIMAP_RESERVE.width &&
    top + width / aspect > viewHeight - MINIMAP_RESERVE.height;
  if (reachesMinimap) {
    width = Math.min(
      width,
      Math.max(
        viewWidth - 2 * MINIMAP_RESERVE.width,
        (viewHeight - MINIMAP_RESERVE.height - top) * aspect,
      ),
    );
  }
  width = Math.max(0, width);
  const height = width / aspect;
  return {
    x: (viewWidth - width) / 2,
    y: viewHeight - top - height,
    width,
    height,
  };
}

export type RearCameraRenderer = Pick<
  WebGLRenderer,
  | 'render'
  | 'setRenderTarget'
  | 'getRenderTarget'
  | 'setViewport'
  | 'setScissor'
  | 'setScissorTest'
>;

export interface RearCamera {
  readonly camera: PerspectiveCamera;
  readonly target: WebGLRenderTarget;
  /** Add this group to the world scene; it holds the guide lines. */
  readonly guides: Group;
  /** One horizontal line per entry of `DISTANCE_LINES`. */
  readonly distanceLines: readonly Line[];
  /** Predicted paths of the rear-left and rear-right corners. */
  readonly dynamicLines: { readonly left: Line; readonly right: Line };
  /** The quad that shows the (horizontally flipped) camera image. */
  readonly screen: Mesh;
  /** True in R (moving or stopped), false in D. */
  readonly visible: boolean;
  /** Follow the car, rebuild the guide lines and show or hide on gear. */
  update(state: Readonly<VehicleState>): void;
  /**
   * When visible: render the camera into its target and draw it at the
   * top-right of a `viewWidth` × `viewHeight` canvas (CSS pixels).
   */
  render(
    renderer: RearCameraRenderer,
    scene: Scene,
    viewWidth: number,
    viewHeight: number,
  ): void;
  dispose(): void;
}

function makeLine(points: number, colour: string, name: string): Line {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(points * 3), 3),
  );
  const line = new Line(geometry, new LineBasicMaterial({ color: colour }));
  line.name = name;
  // Positions are rewritten every frame in world space.
  line.frustumCulled = false;
  line.layers.set(REAR_GUIDE_LAYER);
  return line;
}

function writeLine(
  line: Line,
  points: readonly { readonly x: number; readonly y: number }[],
): void {
  const attribute = line.geometry.getAttribute('position');
  points.forEach((point, index) => {
    const position = worldToThree(point.x, point.y, GUIDE_HEIGHT);
    attribute.setXYZ(index, position.x, position.y, position.z);
  });
  attribute.needsUpdate = true;
}

function placeCamera(
  camera: PerspectiveCamera,
  pose: Readonly<Pose>,
  vehicle: VehicleConfig,
): void {
  camera.position.copy(
    worldToThree(
      pose.x - vehicle.rearOverhang * Math.cos(pose.theta),
      pose.y - vehicle.rearOverhang * Math.sin(pose.theta),
      REAR_CAMERA.height,
    ),
  );
  // Looking back along θ + π and pitched down towards the ground.
  camera.rotation.set(
    -REAR_CAMERA.pitch,
    headingToYaw(pose.theta + Math.PI) - Math.PI / 2,
    0,
  );
  camera.updateMatrixWorld();
}

export function createRearCamera(
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): RearCamera {
  const aspect = REAR_CAMERA_TARGET.width / REAR_CAMERA_TARGET.height;
  const camera = new PerspectiveCamera(
    verticalFov(REAR_CAMERA.horizontalFov, aspect),
    aspect,
    0.05,
    200,
  );
  camera.name = 'rear-camera';
  camera.rotation.order = 'YXZ';
  camera.layers.enable(REAR_GUIDE_LAYER);

  const target = new WebGLRenderTarget(
    REAR_CAMERA_TARGET.width,
    REAR_CAMERA_TARGET.height,
  );
  // Like every rear-view display, the image is mirrored so the car's left
  // stays on the left of the screen.
  target.texture.repeat.set(-1, 1);
  target.texture.offset.set(1, 0);

  const guides = new Group();
  guides.name = 'rear-guides';
  guides.layers.set(REAR_GUIDE_LAYER);
  const distanceLines = DISTANCE_LINES.map((distance, index) =>
    makeLine(
      2,
      DISTANCE_COLOURS[index] ?? DYNAMIC_COLOUR,
      `rear-distance-${String(distance)}`,
    ),
  );
  const samples = predictPath(
    { x: 0, y: 0, theta: 0 },
    0,
    DYNAMIC_LINE_LENGTH,
    'R',
    vehicle,
  ).left.length;
  const dynamicLines = {
    left: makeLine(samples, DYNAMIC_COLOUR, 'rear-dynamic-left'),
    right: makeLine(samples, DYNAMIC_COLOUR, 'rear-dynamic-right'),
  };
  guides.add(...distanceLines, dynamicLines.left, dynamicLines.right);
  guides.visible = false;

  const overlayScene = new Scene();
  const overlayCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  overlayCamera.position.z = 0.5;
  const screen = new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      map: target.texture,
      toneMapped: false,
      depthTest: false,
    }),
  );
  screen.name = 'rear-camera-screen';
  overlayScene.add(screen);

  let visible = false;

  return {
    camera,
    target,
    guides,
    distanceLines,
    dynamicLines,
    screen,
    get visible() {
      return visible;
    },
    update(state) {
      visible = state.gear === 'R';
      guides.visible = visible;
      if (!visible) return;
      placeCamera(camera, state.pose, vehicle);
      // Every guide line comes from the simulation's own `predictPath`: the
      // distance lines are the straight-back prediction at each distance.
      distanceLines.forEach((line, index) => {
        const path = predictPath(
          state.pose,
          0,
          DISTANCE_LINES[index] ?? 0,
          'R',
          vehicle,
        );
        const left = path.left[path.left.length - 1];
        const right = path.right[path.right.length - 1];
        if (left && right) writeLine(line, [left, right]);
      });
      const path = predictPath(
        state.pose,
        state.delta,
        DYNAMIC_LINE_LENGTH,
        'R',
        vehicle,
      );
      writeLine(dynamicLines.left, path.left);
      writeLine(dynamicLines.right, path.right);
    },
    render(renderer, scene, viewWidth, viewHeight) {
      if (!visible) return;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      const rect = overlayRect(viewWidth, viewHeight);
      if (rect.width <= 0) return;
      renderer.setViewport(rect.x, rect.y, rect.width, rect.height);
      renderer.setScissor(rect.x, rect.y, rect.width, rect.height);
      renderer.setScissorTest(true);
      renderer.render(overlayScene, overlayCamera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, viewWidth, viewHeight);
    },
    dispose() {
      // `disposeObject` covers meshes only; lines own their resources too.
      for (const line of [
        ...distanceLines,
        dynamicLines.left,
        dynamicLines.right,
      ]) {
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
      }
      disposeObject(overlayScene);
      target.dispose();
    },
  };
}
