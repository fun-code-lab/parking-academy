import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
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
import type { Obstacle, Rect, Scenario } from '../sim/scenario/types';
import type { Pose } from '../sim/types';
import { createCarGeometry, OWN_BODY_LAYER } from './carModel';
import { headingToYaw, worldToThree } from './driverCamera';
import {
  createAsphaltTexture,
  createShadow,
  createShadowMaterial,
  createShadowTexture,
  createSky,
  SKY_COLORS,
} from './environment';
import { createStreet, PAVEMENT_WIDTH, type Street } from './street';

/** Visual heights in metres; collision geometry stays two-dimensional. */
export const OBSTACLE_HEIGHT: Readonly<Record<Obstacle['kind'], number>> =
  Object.freeze({ car: 1.45, kerb: 0.15, wall: 1.8, pole: 1.0 });
export const PLAYER_HEIGHT = 1.45;
/** Light band on top of the walls, marking where they end against the sky. */
const WALL_CAP_HEIGHT = 0.12;
export const LINE_WIDTH = 0.1;
const LINE_HEIGHT = 0.01;
const TARGET_HEIGHT = 0.014;
/** Above the paint, below the rear camera guide lines. */
export const SHADOW_HEIGHT = 0.017;
const GROUND_MARGIN = 60;

export interface World3d {
  readonly scene: Scene;
  /**
   * One mesh per scenario obstacle, keyed by obstacle id. A parked car's mesh is
   * its invisible collision box, holding the car model as a child.
   */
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

/** Slightly wider than the wall, flush with its top. */
function wallCap(wall: Obstacle, material: Material): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(
      2 * wall.halfL + 0.02,
      WALL_CAP_HEIGHT,
      2 * wall.halfW + 0.02,
    ),
    material,
  );
  mesh.name = `cap:${wall.id}`;
  mesh.position.copy(
    worldToThree(
      wall.cx,
      wall.cy,
      OBSTACLE_HEIGHT.wall - WALL_CAP_HEIGHT / 2 + 0.005,
    ),
  );
  mesh.rotation.y = headingToYaw(wall.theta);
  return mesh;
}

/** +1 or −1: the side of the kerb that faces away from the parking area. */
function outerSide(kerb: Obstacle, centre: Vec2): 1 | -1 {
  return -(kerb.cx - centre.x) * Math.sin(kerb.theta) +
    (kerb.cy - centre.y) * Math.cos(kerb.theta) >=
    0
    ? 1
    : -1;
}

/** A slab on the side of the kerb that faces away from the parking area. */
function pavement(kerb: Obstacle, centre: Vec2, material: Material): Mesh {
  const normal = { x: -Math.sin(kerb.theta), y: Math.cos(kerb.theta) };
  const away = outerSide(kerb, centre);
  const offset = away * (kerb.halfW + PAVEMENT_WIDTH / 2);
  // A hair lower than the kerb, which stays visible as a separate edge.
  const height = OBSTACLE_HEIGHT.kerb - 0.01;
  const mesh = new Mesh(
    new BoxGeometry(2 * kerb.halfL, height, PAVEMENT_WIDTH),
    material,
  );
  mesh.name = `pavement:${kerb.id}`;
  mesh.position.copy(
    worldToThree(
      kerb.cx + normal.x * offset,
      kerb.cy + normal.y * offset,
      height / 2,
    ),
  );
  mesh.rotation.y = headingToYaw(kerb.theta);
  return mesh;
}

/** Kerbed scenarios (parallel and angled) are on a street; others have walls. */
function streetsFor(scenario: Scenario, bounds: Rect, centre: Vec2): Street[] {
  const roadWidth = bounds.maxY - bounds.minY;
  // In angled parking the aisle is beyond the bays: keep the dashes out of it.
  const centreLine =
    scenario.manoeuvre === 'angled' ? roadWidth - 1 : roadWidth * 0.65;
  return scenario.obstacles
    .filter((obstacle) => obstacle.kind === 'kerb')
    .map((kerb) =>
      createStreet(kerb, {
        side: outerSide(kerb, centre),
        roadWidth,
        centreLine,
      }),
    );
}

/** Build the static world from scenario data plus a movable player body. */
export function buildScene(
  scenario: Scenario,
  vehicle: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): World3d {
  const scene = new Scene();
  scene.background = new Color(SKY_COLORS.horizon);
  scene.add(createSky());
  const bounds = sceneBounds(scenario);
  const groundWidth = bounds.maxX - bounds.minX + 2 * GROUND_MARGIN;
  const groundDepth = bounds.maxY - bounds.minY + 2 * GROUND_MARGIN;
  const asphalt = createAsphaltTexture(groundWidth, groundDepth);
  const shadowTexture = createShadowTexture();
  const shadowMaterial = createShadowMaterial(shadowTexture);
  const materials = {
    ground: new MeshStandardMaterial({ map: asphalt }),
    line: new MeshStandardMaterial({ color: palette.spotLine }),
    target: new MeshStandardMaterial({ color: palette.target }),
    // The box of a parked car is not drawn; its car model is.
    car: new MeshStandardMaterial({ visible: false }),
    carModel: new MeshStandardMaterial({ vertexColors: true }),
    kerb: new MeshStandardMaterial({ color: palette.kerb }),
    wall: new MeshStandardMaterial({ color: palette.wall }),
    pole: new MeshStandardMaterial({ color: palette.pole }),
    wallCap: new MeshStandardMaterial({ color: palette.wallCap }),
    pavement: new MeshStandardMaterial({ color: palette.pavement }),
  };

  const ground = new Mesh(
    new PlaneGeometry(groundWidth, groundDepth),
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
    if (obstacle.kind === 'car') {
      const model = new Mesh(
        createCarGeometry(
          2 * obstacle.halfL,
          2 * obstacle.halfW,
          OBSTACLE_HEIGHT.car,
          palette.parkedCar,
        ),
        materials.carModel,
      );
      model.name = `car-model:${obstacle.id}`;
      model.position.y = -OBSTACLE_HEIGHT.car / 2;
      mesh.add(model);
    }
    obstacles.set(obstacle.id, mesh);
    obstacleGroup.add(mesh);
  }
  scene.add(obstacleGroup);

  const trim = new Group();
  trim.name = 'trim';
  const centre = {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
  };
  for (const obstacle of scenario.obstacles) {
    if (obstacle.kind === 'wall')
      trim.add(wallCap(obstacle, materials.wallCap));
    if (obstacle.kind === 'kerb')
      trim.add(pavement(obstacle, centre, materials.pavement));
  }
  scene.add(trim);

  const streets: Street[] = streetsFor(scenario, bounds, centre);
  for (const street of streets) scene.add(street.group);

  const shadows = new Group();
  shadows.name = 'shadows';
  for (const obstacle of scenario.obstacles) {
    if (obstacle.kind !== 'car') continue;
    const shadow = createShadow(
      2 * obstacle.halfL,
      2 * obstacle.halfW,
      shadowMaterial,
    );
    shadow.name = `shadow:${obstacle.id}`;
    shadow.position.copy(worldToThree(obstacle.cx, obstacle.cy, SHADOW_HEIGHT));
    shadow.rotation.y = headingToYaw(obstacle.theta);
    shadows.add(shadow);
  }
  scene.add(shadows);

  const player = new Group();
  player.name = 'player';
  const body = new Mesh(
    createCarGeometry(
      vehicle.length,
      vehicle.width,
      PLAYER_HEIGHT,
      palette.player,
    ),
    materials.carModel,
  );
  body.name = 'player-body';
  body.position.y = -PLAYER_HEIGHT / 2;
  body.layers.set(OWN_BODY_LAYER);
  player.add(body);
  const playerShadow = createShadow(
    vehicle.length,
    vehicle.width,
    shadowMaterial,
  );
  playerShadow.name = 'player-shadow';
  playerShadow.position.y = SHADOW_HEIGHT - PLAYER_HEIGHT / 2;
  player.add(playerShadow);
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
      // Materials do not release the textures they use.
      asphalt.dispose();
      shadowTexture.dispose();
      for (const street of streets) street.dispose();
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
      // Releases the per-instance buffers.
      if (object instanceof InstancedMesh) object.dispose();
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
