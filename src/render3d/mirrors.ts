import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { clampMirrorTilt, MIRROR_TILT } from '../game/mirrorTilt';
import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from '../sim/config';
import type { Pose } from '../sim/types';
import { OWN_BODY_LAYER } from './carModel';
import { DRIVER_FOV, headingToYaw, worldToThree } from './driverCamera';
import { disposeObject } from './scene';

/** Share of the view width left free between the two side mirrors. */
export function widthBetweenSideMirrors(aspect: number): number {
  const halfView =
    SIDE_PANE_DEPTH * Math.tan((DRIVER_FOV * Math.PI) / 360) * aspect;
  // 0.01 is the frame around each pane.
  return (sidePaneOffset(aspect) - SIDE_PANE.width / 2 - 0.01) / halfView;
}

export type MirrorName = 'interior' | 'left' | 'right';
export const MIRROR_NAMES: readonly MirrorName[] = Object.freeze([
  'interior',
  'left',
  'right',
]);

/** Render-target limits in pixels (NFR-2). */
export const SIDE_MIRROR_MAX_SIZE = Object.freeze({ width: 256, height: 128 });
export const INTERIOR_MIRROR_MAX_SIZE = Object.freeze({
  width: 512,
  height: 128,
});

/**
 * Objects on this layer are seen by the driver camera only. The interior and
 * the mirror panes live here, so the mirror cameras (layer 0) never render the
 * player's own cockpit or a mirror inside another mirror.
 */
export const COCKPIT_LAYER = 1;

interface MirrorSpec {
  readonly name: MirrorName;
  /** Camera position relative to the rear axle: ahead, to the left, high. */
  readonly forward: number;
  readonly left: number;
  readonly height: number;
  /** Rotation away from straight back, positive towards the car's left. */
  readonly toe: number;
  /** Tilt from level in radians, negative towards the ground. */
  readonly pitch: number;
  /** Vertical field of view in degrees. */
  readonly fov: number;
  readonly target: { readonly width: number; readonly height: number };
  /** Pane size and centre in driver-camera space (x right, y up, −z ahead). */
  readonly pane: { readonly width: number; readonly height: number };
  readonly paneCentre: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
}

const SIDE_TOE = 0.14;
const SIDE_LATERAL_CLEARANCE = 0.08;
/** Side mirrors look down by default, to show the kerb (FR-27). */
export const SIDE_MIRROR_DEFAULT_PITCH = (MIRROR_TILT.default * Math.PI) / 180;
/** Side panes sit high enough to stay clear of the bottom-left minimap. */
const SIDE_PANE = Object.freeze({ width: 0.364, height: 0.182 });
const SIDE_PANE_DEPTH = 0.65;
/** Furthest the side panes go from the middle of the view on wide screens. */
const SIDE_PANE_REACH = 0.72;
/** Just over the 0.01 frame, so narrow views keep room between the panes. */
const SIDE_PANE_EDGE_GAP = 0.012;

/** Sideways position of the side panes so they stay on screen at `aspect`. */
export function sidePaneOffset(aspect: number): number {
  const halfView =
    SIDE_PANE_DEPTH * Math.tan((DRIVER_FOV * Math.PI) / 360) * aspect;
  return Math.min(
    SIDE_PANE_REACH,
    halfView - SIDE_PANE.width / 2 - SIDE_PANE_EDGE_GAP,
  );
}

function specs(vehicle: VehicleConfig): readonly MirrorSpec[] {
  const side = vehicle.width / 2 + SIDE_LATERAL_CLEARANCE;
  return [
    {
      name: 'interior',
      forward: 1.1,
      left: 0,
      height: 1.3,
      toe: 0,
      pitch: 0,
      fov: 22,
      target: INTERIOR_MIRROR_MAX_SIZE,
      pane: { width: 0.48, height: 0.12 },
      paneCentre: { x: 0, y: 0.31, z: -0.6 },
    },
    {
      name: 'left',
      forward: 1,
      left: side,
      height: 1,
      toe: SIDE_TOE,
      pitch: SIDE_MIRROR_DEFAULT_PITCH,
      fov: 32,
      target: SIDE_MIRROR_MAX_SIZE,
      pane: SIDE_PANE,
      paneCentre: { x: -SIDE_PANE_REACH, y: 0.09, z: -SIDE_PANE_DEPTH },
    },
    {
      name: 'right',
      forward: 1,
      left: -side,
      height: 1,
      toe: -SIDE_TOE,
      pitch: SIDE_MIRROR_DEFAULT_PITCH,
      fov: 32,
      target: SIDE_MIRROR_MAX_SIZE,
      pane: SIDE_PANE,
      paneCentre: { x: SIDE_PANE_REACH, y: 0.09, z: -SIDE_PANE_DEPTH },
    },
  ];
}

export interface Mirror {
  readonly name: MirrorName;
  readonly camera: PerspectiveCamera;
  readonly target: WebGLRenderTarget;
  /** The pane shown to the driver; its texture is flipped like a real mirror. */
  readonly pane: Mesh;
  /** Number of frames this mirror has rendered. */
  lastRenderTick: number;
}

export interface MirrorStatus {
  readonly name: MirrorName;
  readonly lastRenderTick: number;
}

export type MirrorRenderer = Pick<
  WebGLRenderer,
  'render' | 'setRenderTarget' | 'getRenderTarget'
>;

export interface Mirrors {
  /** Add this group to the driver camera; it holds the three mirror panes. */
  readonly group: Group;
  readonly mirrors: readonly Mirror[];
  /** Name and last render tick of each mirror, for the test hook. */
  readonly status: readonly MirrorStatus[];
  /** Keep the side panes inside a view of the given width / height. */
  layout(aspect: number): void;
  /** Move the three mirror cameras to the car's pose. */
  update(pose: Readonly<Pose>): void;
  /** Tilt both side mirrors, in degrees, clamped to the allowed range. */
  setTilt(degrees: number): void;
  /** Render every mirror camera into its target, then restore the target. */
  render(renderer: MirrorRenderer, scene: Scene): void;
  dispose(): void;
}

/** Keep an object (and its children) out of the mirror cameras' view. */
export function hideFromMirrors(root: Object3D): void {
  root.traverse((object) => {
    object.layers.set(COCKPIT_LAYER);
  });
}

/** Only the side mirrors can be tilted; the interior one keeps its pitch. */
function pitchOf(spec: MirrorSpec, sidePitch: number): number {
  return spec.name === 'interior' ? spec.pitch : sidePitch;
}

function placeMirror(
  camera: PerspectiveCamera,
  spec: MirrorSpec,
  pose: Readonly<Pose>,
  sidePitch: number,
): void {
  const cos = Math.cos(pose.theta);
  const sin = Math.sin(pose.theta);
  camera.position.copy(
    worldToThree(
      pose.x + spec.forward * cos - spec.left * sin,
      pose.y + spec.forward * sin + spec.left * cos,
      spec.height,
    ),
  );
  // Looking back along θ + π; the toe turns it outwards, away from the body.
  const look = pose.theta + Math.PI - spec.toe;
  camera.rotation.set(
    pitchOf(spec, sidePitch),
    headingToYaw(look) - Math.PI / 2,
    0,
  );
  camera.updateMatrixWorld();
}

export function createMirrors(
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): Mirrors {
  const group = new Group();
  group.name = 'mirrors';
  const frameMaterial = new MeshBasicMaterial({ color: '#15171a' });
  const mirrors: Mirror[] = [];
  const bySpec = new Map<Mirror, MirrorSpec>();
  const sideMounts: { side: number; parts: Mesh[] }[] = [];
  let sidePitch = SIDE_MIRROR_DEFAULT_PITCH;

  for (const spec of specs(vehicle)) {
    const target = new WebGLRenderTarget(spec.target.width, spec.target.height);
    // A negative repeat mirrors the image; the offset puts it back in [0, 1].
    target.texture.repeat.set(-1, 1);
    target.texture.offset.set(1, 0);
    const camera = new PerspectiveCamera(
      spec.fov,
      spec.target.width / spec.target.height,
      0.1,
      200,
    );
    camera.name = `mirror-camera-${spec.name}`;
    camera.rotation.order = 'YXZ';
    // The side mirrors show the flank of the player's own car.
    if (spec.name !== 'interior') camera.layers.enable(OWN_BODY_LAYER);

    const pane = new Mesh(
      new PlaneGeometry(spec.pane.width, spec.pane.height),
      new MeshBasicMaterial({ map: target.texture, toneMapped: false }),
    );
    pane.name = `mirror-${spec.name}`;
    pane.position.set(spec.paneCentre.x, spec.paneCentre.y, spec.paneCentre.z);
    const frame = new Mesh(
      new BoxGeometry(spec.pane.width + 0.02, spec.pane.height + 0.02, 0.004),
      frameMaterial,
    );
    frame.name = `mirror-frame-${spec.name}`;
    frame.position.set(
      spec.paneCentre.x,
      spec.paneCentre.y,
      spec.paneCentre.z - 0.004,
    );
    group.add(frame, pane);
    if (spec.name !== 'interior')
      sideMounts.push({ side: Math.sign(spec.left), parts: [frame, pane] });

    const mirror: Mirror = {
      name: spec.name,
      camera,
      target,
      pane,
      lastRenderTick: 0,
    };
    mirrors.push(mirror);
    bySpec.set(mirror, spec);
  }
  hideFromMirrors(group);

  return {
    group,
    mirrors,
    get status() {
      return mirrors.map(({ name, lastRenderTick }) => ({
        name,
        lastRenderTick,
      }));
    },
    layout(aspect) {
      const offset = sidePaneOffset(aspect);
      // The car's left is the left of the driver's view (negative x).
      for (const { side, parts } of sideMounts)
        for (const part of parts) part.position.x = -side * offset;
    },
    update(pose) {
      for (const mirror of mirrors) {
        const spec = bySpec.get(mirror);
        if (spec) placeMirror(mirror.camera, spec, pose, sidePitch);
      }
    },
    setTilt(degrees) {
      sidePitch = (clampMirrorTilt(degrees) * Math.PI) / 180;
      for (const mirror of mirrors) {
        const spec = bySpec.get(mirror);
        if (!spec) continue;
        mirror.camera.rotation.x = pitchOf(spec, sidePitch);
        mirror.camera.updateMatrixWorld();
      }
    },
    render(renderer, scene) {
      const previous = renderer.getRenderTarget();
      for (const mirror of mirrors) {
        renderer.setRenderTarget(mirror.target);
        renderer.render(scene, mirror.camera);
        mirror.lastRenderTick += 1;
      }
      renderer.setRenderTarget(previous);
    },
    dispose() {
      disposeObject(group);
      for (const mirror of mirrors) mirror.target.dispose();
    },
  };
}
