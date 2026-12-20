import { Vector2, WebGLRenderer, type PerspectiveCamera } from 'three';
import type { Scenario } from '../sim/scenario/types';
import type { VehicleState } from '../sim/types';
import { createDriverCamera, updateDriverCamera } from './driverCamera';
import { attachInterior, createInterior, type Interior } from './interior';
import {
  COCKPIT_LAYER,
  createMirrors,
  hideFromMirrors,
  type MirrorStatus,
  widthBetweenSideMirrors,
} from './mirrors';
import { createRearCamera } from './rearCamera';
import { buildScene, type World3d } from './scene';

/** First-person renderer; this module is loaded on demand with `import()`. */
export class Renderer3d {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera = createDriverCamera();
  private readonly interior: Interior = createInterior();
  private readonly mirrors = createMirrors();
  private readonly rearCamera = createRearCamera();
  private readonly size = new Vector2();
  private world: World3d | null = null;
  private scenario: Scenario | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    attachInterior(this.camera, this.interior);
    this.camera.add(this.mirrors.group);
    // The cockpit and the mirror panes are for the driver's eyes only.
    hideFromMirrors(this.interior.group);
    this.camera.layers.enable(COCKPIT_LAYER);
  }

  render(scenario: Scenario, state: Readonly<VehicleState>): void {
    // Session replaces its scenario object on every load, so identity suffices.
    if (scenario !== this.scenario || !this.world) {
      // The camera rig (with the interior) and the rear guide lines outlive
      // the scene they sit in.
      this.camera.removeFromParent();
      this.rearCamera.guides.removeFromParent();
      this.world?.dispose();
      this.world = buildScene(scenario);
      this.world.scene.add(this.camera, this.rearCamera.guides);
      this.scenario = scenario;
    }
    const ratio = globalThis.devicePixelRatio || 1;
    const width = this.canvas.clientWidth || this.canvas.width / ratio;
    const height = this.canvas.clientHeight || this.canvas.height / ratio;
    if (width <= 0 || height <= 0) return;
    this.renderer.setPixelRatio(ratio);
    const size = this.renderer.getSize(this.size);
    if (size.x !== width || size.y !== height)
      this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.mirrors.layout(this.camera.aspect);
    this.world.updatePlayer(state.pose);
    updateDriverCamera(this.camera, state.pose);
    this.interior.setSteering(state.delta);
    this.mirrors.update(state.pose);
    this.rearCamera.update(state);
    this.mirrors.render(this.renderer, this.world.scene);
    this.renderer.render(this.world.scene, this.camera);
    // Drawn last, as an overlay on top of the windscreen view (R only).
    this.rearCamera.render(this.renderer, this.world.scene, width, height);
  }

  setMirrorTilt(degrees: number): void {
    this.mirrors.setTilt(degrees);
  }

  /** Share of the view width between the side mirrors, to place controls. */
  get sideMirrorGap(): number {
    return widthBetweenSideMirrors(this.camera.aspect);
  }

  /** Test hook: whether the rear camera overlay is shown (gear R). */
  get rearCameraVisible(): boolean {
    return this.rearCamera.visible;
  }

  /** Test hook: current steering wheel angle in radians. */
  get wheelRotation(): number {
    return this.interior.wheelRotation;
  }

  /** Test hook: the three mirrors and the last frame each one rendered. */
  get mirrorStatus(): readonly MirrorStatus[] {
    return this.mirrors.status;
  }

  dispose(): void {
    this.camera.removeFromParent();
    this.rearCamera.guides.removeFromParent();
    this.world?.dispose();
    this.interior.dispose();
    this.mirrors.dispose();
    this.rearCamera.dispose();
    this.world = null;
    this.scenario = null;
    this.renderer.dispose();
  }
}

export function createRenderer3d(canvas: HTMLCanvasElement): Renderer3d {
  return new Renderer3d(canvas);
}
