import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  TorusGeometry,
  type Object3D,
} from 'three';
import { palette } from '../render2d/palette';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { bonnetProfile } from './carModel';
import { DRIVER_EYE } from './driverCamera';
import { disposeObject } from './scene';

/** Sizes in metres, in camera space: x right, y up, the view looks down −z. */
const DASH = Object.freeze({ width: 1.7, height: 0.3, depth: 0.45 });
const DASH_CENTRE = Object.freeze({ x: 0, y: -0.55, z: -0.75 });
const WHEEL_RADIUS = 0.17;
const WHEEL_TUBE = 0.014;
const WHEEL_CENTRE = Object.freeze({ x: 0, y: -0.43, z: -0.6 });
/** The wheel leans back so its top edge points away from the driver. */
const WHEEL_TILT = -0.9;
const PILLAR_WIDTH = 0.07;
const PILLAR_REACH = 0.9;
/** Underside of the bonnet and cowl, never seen from the driver's seat. */
const NOSE_BASE = 0.5;
/** The dark strip between the dashboard and the bonnet, in metres ahead. */
const COWL = Object.freeze({ from: 0.95, top: 0.9 });

/**
 * A slab of the car's nose in camera space, from a side profile given as
 * (metres ahead of the eye, height above the ground).
 */
function noseSlab(
  profile: readonly (readonly [number, number])[],
  width: number,
): ExtrudeGeometry {
  const first = profile[0]?.[0] ?? 0;
  const last = profile[profile.length - 1]?.[0] ?? 0;
  const shape = new Shape();
  shape.moveTo(first, NOSE_BASE);
  for (const [ahead, up] of profile) shape.lineTo(ahead, up);
  shape.lineTo(last, NOSE_BASE);
  const geometry = new ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });
  // Ahead becomes −z; the car's centre line is to the right of the driver.
  geometry.rotateY(Math.PI / 2);
  geometry.translate(DRIVER_EYE.left - width / 2, -DRIVER_EYE.height, 0);
  return geometry;
}

/**
 * The bonnet, ending where the collision footprint ends, so the driver sees
 * how far the front of the car reaches.
 */
function createBonnet(trim: MeshStandardMaterial): Mesh[] {
  const { length, width, rearOverhang } = DEFAULT_VEHICLE_CONFIG;
  // Distance from the eye to the middle of the car.
  const centre = length / 2 - rearOverhang - DRIVER_EYE.forward;
  const profile = bonnetProfile(length).map(
    ([along, up]) => [centre + along, up] as const,
  );
  const tip = profile[profile.length - 1];
  const bonnet = new Mesh(
    noseSlab(
      tip ? [...profile, [centre + length / 2, tip[1]]] : profile,
      width - 0.08,
    ),
    new MeshStandardMaterial({ color: palette.player }),
  );
  bonnet.name = 'bonnet';
  const cowl = new Mesh(
    noseSlab(
      [
        [COWL.from, COWL.top],
        [(profile[0]?.[0] ?? COWL.from) - 0.005, COWL.top],
      ],
      width - 0.08,
    ),
    trim,
  );
  cowl.name = 'cowl';
  return [bonnet, cowl];
}

export interface Interior {
  /** Add this group to the driver camera so it moves with the rig. */
  readonly group: Group;
  readonly dashboard: Mesh;
  readonly wheel: Group;
  /** Current steering wheel angle in radians (positive turns counter-clockwise). */
  readonly wheelRotation: number;
  /** Rotate the wheel for the front-wheel steering angle `delta` (radians). */
  setSteering(delta: number): void;
  dispose(): void;
}

export function steeringWheelAngle(
  delta: number,
  steeringRatio = DEFAULT_VEHICLE_CONFIG.steeringRatio,
): number {
  return delta * steeringRatio;
}

export function createInterior(
  steeringRatio = DEFAULT_VEHICLE_CONFIG.steeringRatio,
): Interior {
  const trim = new MeshStandardMaterial({ color: '#2b2e33' });
  const group = new Group();
  group.name = 'interior';

  const dashboard = new Mesh(
    new BoxGeometry(DASH.width, DASH.height, DASH.depth),
    trim,
  );
  dashboard.name = 'dashboard';
  dashboard.position.set(DASH_CENTRE.x, DASH_CENTRE.y, DASH_CENTRE.z);
  group.add(dashboard);
  group.add(...createBonnet(trim));

  // Windscreen pillars flank the view; they are thin and sit near the edges.
  const pillarGeometry = new BoxGeometry(PILLAR_WIDTH, 1.2, PILLAR_WIDTH);
  for (const side of [-1, 1] as const) {
    const pillar = new Mesh(pillarGeometry, trim);
    pillar.name = side < 0 ? 'pillar-left' : 'pillar-right';
    pillar.position.set(side * 0.62, 0.05, -PILLAR_REACH);
    pillar.rotation.z = -side * 0.18;
    group.add(pillar);
  }

  const mount = new Group();
  mount.name = 'wheel-mount';
  mount.position.set(WHEEL_CENTRE.x, WHEEL_CENTRE.y, WHEEL_CENTRE.z);
  mount.rotation.x = WHEEL_TILT;
  group.add(mount);

  const wheel = new Group();
  wheel.name = 'steering-wheel';
  const rim = new Mesh(
    new TorusGeometry(WHEEL_RADIUS, WHEEL_TUBE, 8, 32),
    trim,
  );
  rim.name = 'wheel-rim';
  wheel.add(rim);
  const hub = new Mesh(new CylinderGeometry(0.035, 0.035, 0.03, 16), trim);
  hub.name = 'wheel-hub';
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const spokeGeometry = new BoxGeometry(WHEEL_RADIUS * 2, 0.02, 0.012);
  // Two spokes: one across the wheel, one down towards the driver's lap.
  const across = new Mesh(spokeGeometry, trim);
  across.name = 'spoke-across';
  wheel.add(across);
  const down = new Mesh(new BoxGeometry(0.02, WHEEL_RADIUS, 0.012), trim);
  down.name = 'spoke-down';
  down.position.y = -WHEEL_RADIUS / 2;
  wheel.add(down);
  mount.add(wheel);

  const interior: Interior = {
    group,
    dashboard,
    wheel,
    get wheelRotation() {
      return wheel.rotation.z;
    },
    setSteering(delta: number) {
      wheel.rotation.z = steeringWheelAngle(delta, steeringRatio);
    },
    dispose() {
      disposeObject(group);
    },
  };
  return interior;
}

/** Attach the interior to a camera (or any rig object). */
export function attachInterior(rig: Object3D, interior: Interior): void {
  rig.add(interior.group);
}
