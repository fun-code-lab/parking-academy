// Three.js modules: import them only through dynamic `import()` from the 2D game.
export {
  DRIVER_EYE,
  DRIVER_FOV,
  createDriverCamera,
  driverEye,
  updateDriverCamera,
  worldToThree,
} from './driverCamera';
export { attachInterior, createInterior, steeringWheelAngle } from './interior';
export type { Interior } from './interior';
export {
  COCKPIT_LAYER,
  MIRROR_NAMES,
  createMirrors,
  hideFromMirrors,
} from './mirrors';
export type { Mirror, MirrorName, MirrorStatus, Mirrors } from './mirrors';
export {
  REAR_CAMERA,
  REAR_CAMERA_TARGET,
  REAR_GUIDE_LAYER,
  createRearCamera,
  overlayRect,
} from './rearCamera';
export type { RearCamera } from './rearCamera';
export { buildScene, disposeObject } from './scene';
export type { World3d } from './scene';
export { Renderer3d, createRenderer3d } from './renderer3d';
