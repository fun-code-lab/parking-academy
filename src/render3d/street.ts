import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  LinearFilter,
  MeshLambertMaterial,
  Object3D,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
} from 'three';
import { palette } from '../render2d/palette';
import { PAVEMENT_WIDTH } from '../render2d/pavement';
import { headingToYaw, worldToThree } from './driverCamera';
import { noise } from './environment';

/**
 * Street scenery for the parallel and angled scenarios. It is purely visual and
 * uses instancing, so each kind of object costs one draw call per view.
 */
/** Half length of the street, well beyond the ends of the kerb. */
const STREET_HALF_LENGTH = 45;
/** Gap between the far pavement and the buildings across the road. */
const FAR_SETBACK = 3;
const FACADES = ['#e8d3b0', '#c9d3c0', '#d9b7a6', '#bfc8d6', '#e6e1d4'];
const WINDOW_PIXELS = 64;

export interface Street {
  readonly group: Group;
  dispose(): void;
}

/** A facade with three columns and four rows of windows, tinted per building. */
function createFacadeTexture(): DataTexture {
  const data = new Uint8Array(WINDOW_PIXELS * WINDOW_PIXELS * 4);
  for (let y = 0; y < WINDOW_PIXELS; y++)
    for (let x = 0; x < WINDOW_PIXELS; x++) {
      const column = (x % 21) / 21;
      const row = (y % 16) / 16;
      const glass = column > 0.25 && column < 0.75 && row > 0.25 && row < 0.8;
      data.set(
        glass ? [80, 100, 125, 255] : [255, 255, 255, 255],
        (y * WINDOW_PIXELS + x) * 4,
      );
    }
  const texture = new DataTexture(data, WINDOW_PIXELS, WINDOW_PIXELS);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

interface Placement {
  /** Distance along the kerb and away from the road (negative = across it). */
  readonly along: number;
  readonly away: number;
  readonly height: number;
  readonly size: readonly [number, number, number];
  readonly color?: string;
}

export interface StreetEdge {
  /** The kerb along the back of the parking lane. */
  readonly cx: number;
  readonly cy: number;
  readonly theta: number;
  readonly halfW: number;
}

export interface StreetLayout {
  /** +1 or −1: which side of the edge faces away from the road. */
  readonly side: 1 | -1;
  /** From the edge to the opposite side of the road. */
  readonly roadWidth: number;
  /** From the edge to the dashed line of the road. */
  readonly centreLine: number;
}

export function createStreet(edge: StreetEdge, layout: StreetLayout): Street {
  const { side, roadWidth, centreLine } = layout;
  const group = new Group();
  group.name = 'street';
  const texture = createFacadeTexture();
  const random = noise(4711);
  const cos = Math.cos(edge.theta);
  const sin = Math.sin(edge.theta);

  const instances = (
    name: string,
    geometry: BufferGeometry,
    material: Material,
    placements: readonly Placement[],
  ): void => {
    const mesh = new InstancedMesh(geometry, material, placements.length);
    mesh.name = name;
    const dummy = new Object3D();
    const color = new Color();
    placements.forEach((item, index) => {
      const away = side * item.away;
      dummy.position.copy(
        worldToThree(
          edge.cx + item.along * cos - away * sin,
          edge.cy + item.along * sin + away * cos,
          item.height,
        ),
      );
      dummy.rotation.y = headingToYaw(edge.theta);
      dummy.scale.set(...item.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      if (item.color) mesh.setColorAt(index, color.set(item.color));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  };

  const buildings: Placement[] = [];
  const near = edge.halfW + PAVEMENT_WIDTH;
  const farPavement = -(roadWidth + PAVEMENT_WIDTH / 2);
  for (const front of [near, -(roadWidth + PAVEMENT_WIDTH + FAR_SETBACK)]) {
    let along = -STREET_HALF_LENGTH;
    while (along < STREET_HALF_LENGTH) {
      const width = 5 + random() * 4;
      const height = 5 + random() * 4;
      const depth = 4;
      buildings.push({
        along: along + width / 2,
        away: front + Math.sign(front) * (depth / 2),
        height: height / 2,
        size: [width - 0.2, height, depth],
        color: FACADES[Math.floor(random() * FACADES.length)],
      });
      along += width;
    }
  }
  instances(
    'buildings',
    new BoxGeometry(1, 1, 1),
    new MeshLambertMaterial({ map: texture }),
    buildings,
  );

  const trees = Array.from({ length: 11 }, (_, i) => (i - 5) * 7);
  const treeAway = near - 0.7;
  instances(
    'trunks',
    new CylinderGeometry(0.5, 0.5, 1, 6),
    new MeshLambertMaterial({ color: '#6b4a33' }),
    trees.map((along) => ({
      along,
      away: treeAway,
      height: 0.8,
      size: [0.25, 1.6, 0.25],
    })),
  );
  instances(
    'crowns',
    new ConeGeometry(0.5, 1, 8),
    new MeshLambertMaterial({ color: '#2f6b3a' }),
    trees.map((along) => ({
      along,
      away: treeAway,
      height: 2.6,
      size: [1.5, 2.2, 1.5],
    })),
  );

  const long = 2 * STREET_HALF_LENGTH;
  instances(
    'far-pavement',
    new BoxGeometry(1, 1, 1),
    new MeshLambertMaterial({ color: palette.pavement }),
    [
      {
        along: 0,
        away: farPavement,
        height: 0.004,
        size: [long, 0.008, PAVEMENT_WIDTH],
      },
    ],
  );
  instances(
    'centre-line',
    new BoxGeometry(1, 1, 1),
    new MeshLambertMaterial({ color: '#ffffff' }),
    Array.from({ length: Math.floor(long / 4) }, (_, i) => ({
      along: -STREET_HALF_LENGTH + 2 + i * 4,
      away: -centreLine,
      height: 0.006,
      size: [2, 0.01, 0.12] as const,
    })),
  );

  return {
    group,
    dispose: () => {
      texture.dispose();
    },
  };
}
