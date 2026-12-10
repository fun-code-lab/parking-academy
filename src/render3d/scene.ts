import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { palette } from '../render2d/palette';
import { sceneBounds } from '../render2d/renderer2d';
import { DEFAULT_VEHICLE_CONFIG, type VehicleConfig } from '../sim/config';
import { carObb } from '../sim/vehicle/kinematics';
import type { Vec2 } from '../sim/math/vec2';
import type { Obstacle, Scenario } from '../sim/scenario/types';
import type { Pose } from '../sim/types';
import { headingToYaw, worldToThree } from './driverCamera';

/** Visual heights in metres; collision geometry stays two-dimensional. */
export const OBSTACLE_HEIGHT: Readonly<Record<Obstacle['kind'], number>> =
  Object.freeze({ car: 1.45, kerb: 0.15, wall: 1.0, pole: 1.0 });
export const PLAYER_HEIGHT = 1.45;
export const LINE_WIDTH = 0.1;
const LINE_HEIGHT = 0.01;
const TARGET_HEIGHT = 0.014;
const GROUND_MARGIN = 60;

export interface World3d {
  readonly scene: Scene;
  /** One mesh per scenario obstacle, keyed by obstacle id. */
  readonly obstacles: ReadonlyMap<string, Mesh>;
  readonly player: Group;
  updatePlayer(pose: Readonly<Pose>): void;
  dispose(): void;
}

function strip(
  from: Vec2,
  to: Vec2,
  height: number,
  material: Material,
  name: string,
): Mesh {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const mesh = new Mesh(
    new BoxGeometry(length + LINE_WIDTH, height, LINE_WIDTH),
    material,
  );
  mesh.name = name;
  mesh.position.copy(
    worldToThree((from.x + to.x) / 2, (from.y + to.y) / 2, height / 2),
  );
  mesh.rotation.y = headingToYaw(Math.atan2(to.y - from.y, to.x - from.x));
  return mesh;
}

function obstacleMesh(obstacle: Obstacle, material: Material): Mesh {
  const height = OBSTACLE_HEIGHT[obstacle.kind];
  // Poles are inscribed in their collision box so the car never looks embedded.
  const geometry =
    obstacle.kind === 'pole'
      ? new CylinderGeometry(
          Math.min(obstacle.halfL, obstacle.halfW),
          Math.min(obstacle.halfL, obstacle.halfW),
          height,
          16,
        )
      : new BoxGeometry(2 * obstacle.halfL, height, 2 * obstacle.halfW);
  const mesh = new Mesh(geometry, material);
  mesh.name = obstacle.id;
  mesh.userData.kind = obstacle.kind;
  mesh.position.copy(worldToThree(obstacle.cx, obstacle.cy, height / 2));
  mesh.rotation.y = headingToYaw(obstacle.theta);
  return mesh;
}

/** Build the static world from scenario data plus a movable player body. */
export function buildScene(
  scenario: Scenario,
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): World3d {
  const scene = new Scene();
  scene.background = new Color('#a9c8e6');
  const materials = {
    ground: new MeshStandardMaterial({ color: palette.asphalt }),
    line: new MeshStandardMaterial({ color: palette.spotLine }),
    target: new MeshStandardMaterial({ color: palette.target }),
    car: new MeshStandardMaterial({ color: palette.parkedCar }),
    kerb: new MeshStandardMaterial({ color: palette.kerb }),
    wall: new MeshStandardMaterial({ color: palette.wall }),
    pole: new MeshStandardMaterial({ color: palette.pole }),
    player: new MeshStandardMaterial({ color: palette.player }),
  };

  const bounds = sceneBounds(scenario);
  const ground = new Mesh(
    new PlaneGeometry(
      bounds.maxX - bounds.minX + 2 * GROUND_MARGIN,
      bounds.maxY - bounds.minY + 2 * GROUND_MARGIN,
    ),
    materials.ground,
  );
  ground.name = 'ground';
  ground.rotation.x = -Math.PI / 2;
  ground.position.copy(
    worldToThree(
      (bounds.minX + bounds.maxX) / 2,
      (bounds.minY + bounds.maxY) / 2,
    ),
  );
  scene.add(ground);

  const lines = new Group();
  lines.name = 'lines';
  for (const spot of scenario.spots)
    spot.lines.forEach((line, index) => {
      lines.add(
        strip(
          line.from,
          line.to,
          LINE_HEIGHT,
          materials.line,
          `${spot.id}:${String(index)}`,
        ),
      );
    });
  scene.add(lines);

  // The target outline sits slightly above shared spot lines to avoid z-fighting.
  const target = new Group();
  target.name = 'target';
  const polygon = scenario.target.polygon;
  polygon.forEach((point, index) => {
    const next = polygon[(index + 1) % polygon.length] ?? point;
    target.add(
      strip(
        point,
        next,
        TARGET_HEIGHT,
        materials.target,
        `target:${String(index)}`,
      ),
    );
  });
  scene.add(target);

  const obstacleGroup = new Group();
  obstacleGroup.name = 'obstacles';
  const obstacles = new Map<string, Mesh>();
  for (const obstacle of scenario.obstacles) {
    const mesh = obstacleMesh(obstacle, materials[obstacle.kind]);
    obstacles.set(obstacle.id, mesh);
    obstacleGroup.add(mesh);
  }
  scene.add(obstacleGroup);

  const player = new Group();
  player.name = 'player';
  const body = new Mesh(
    new BoxGeometry(vehicle.length, PLAYER_HEIGHT, vehicle.width),
    materials.player,
  );
  body.name = 'player-body';
  player.add(body);
  scene.add(player);
  const updatePlayer = (pose: Readonly<Pose>): void => {
    const obb = carObb(pose, vehicle);
    player.position.copy(worldToThree(obb.cx, obb.cy, PLAYER_HEIGHT / 2));
    player.rotation.y = headingToYaw(pose.theta);
  };
  updatePlayer(scenario.startPose);

  scene.add(new AmbientLight('#ffffff', 0.9));
  const sun = new DirectionalLight('#ffffff', 1.6);
  sun.position.set(20, 40, 10);
  scene.add(sun);

  return {
    scene,
    obstacles,
    player,
    updatePlayer,
    dispose: () => {
      disposeObject(scene);
    },
  };
}

/** Release every geometry and material reachable from the object. */
export function disposeObject(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      geometries.add(object.geometry as BufferGeometry);
      const material = object.material as Material | Material[];
      for (const item of Array.isArray(material) ? material : [material])
        materials.add(item);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
