import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The player's own body: only the side mirrors see it. The driver, the interior
 * mirror and the rear camera sit inside or against it, so they never do.
 */
export const OWN_BODY_LAYER = 3;

export const CAR_COLORS = Object.freeze({
  glass: '#223040',
  tyre: '#16181b',
  hub: '#c9ced4',
  headlight: '#fff3c4',
  taillight: '#d63a2f',
});

const WHEEL_RADIUS = 0.32;
const WHEEL_WIDTH = 0.22;
const ARCH_RADIUS = WHEEL_RADIUS + 0.06;
/** Underside of the body. */
const SILL = 0.28;
/** How far the lamps stick out of the body, up to the collision footprint. */
const LAMP_DEPTH = 0.02;

type Point = readonly [number, number];

/**
 * Side profile of the bonnet as (along, up) from the middle of the car, from
 * the windscreen to the tip of the nose. The driver view draws the same shape.
 */
export function bonnetProfile(length: number): readonly Point[] {
  const end = length / 2 - LAMP_DEPTH;
  return [
    [length * 0.2, 0.92],
    [end - 0.12, 0.74],
    [end, 0.62],
  ];
}

/** Give every vertex one colour, so all the parts can share one material. */
function tint(source: BufferGeometry, hex: string): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const color = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** A side profile (along, up) given a width across the car. */
function slab(shape: Shape, width: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 6,
  });
  geometry.translate(0, 0, -width / 2);
  return geometry;
}

function polygon(points: readonly Point[]): Shape {
  const shape = new Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  return shape;
}

function box(
  size: readonly [number, number, number],
  centre: readonly [number, number, number],
): BufferGeometry {
  return new BoxGeometry(...size).translate(...centre);
}

/**
 * A car that fills the given footprint exactly, merged into a single geometry
 * (one draw call, like the box it replaces). The origin is the middle of the
 * footprint on the ground; the front points along +x.
 */
export function createCarGeometry(
  length: number,
  width: number,
  height: number,
  paint: string,
): BufferGeometry {
  const end = length / 2 - LAMP_DEPTH;
  const axles = [-length * 0.32, length * 0.3] as const;

  const body = new Shape();
  body.moveTo(-end, SILL);
  const archAngle = Math.asin((WHEEL_RADIUS - SILL) / ARCH_RADIUS);
  for (const axle of axles)
    body.absarc(
      axle,
      WHEEL_RADIUS,
      ARCH_RADIUS,
      Math.PI + archAngle,
      -archAngle,
      true,
    );
  body.lineTo(end, SILL);
  for (const [along, up] of [...bonnetProfile(length)].reverse())
    body.lineTo(along, up);
  body.lineTo(-end + 0.12, 0.96);
  body.lineTo(-end, 0.82);

  const glass = polygon([
    [length * 0.2, 0.9],
    [length * 0.06, height - 0.06],
    [-length * 0.27, height - 0.06],
    [-length * 0.39, 0.93],
  ]);
  const roof = polygon([
    [length * 0.075, height - 0.07],
    [length * 0.045, height],
    [-length * 0.26, height],
    [-length * 0.285, height - 0.07],
  ]);

  const parts = [
    tint(slab(body, width - 0.08), paint),
    tint(slab(glass, width - 0.24), CAR_COLORS.glass),
    tint(slab(roof, width - 0.22), paint),
    // Central pillar, splitting the side windows in two.
    tint(
      box(
        [0.09, height - 0.98, width - 0.22],
        [-length * 0.09, (height + 0.86) / 2, 0],
      ),
      paint,
    ),
  ];

  for (const side of [-1, 1]) {
    for (const axle of axles) {
      const face = side * (width / 2 - 0.01);
      parts.push(
        tint(
          new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 16)
            .rotateX(Math.PI / 2)
            .translate(axle, WHEEL_RADIUS, face - (side * WHEEL_WIDTH) / 2),
          CAR_COLORS.tyre,
        ),
        tint(
          new CylinderGeometry(0.17, 0.17, 0.02, 12)
            .rotateX(Math.PI / 2)
            .translate(axle, WHEEL_RADIUS, face),
          CAR_COLORS.hub,
        ),
      );
    }
    const across = side * (width / 2 - 0.34);
    const reach = length / 2 - LAMP_DEPTH / 2;
    parts.push(
      tint(
        box([LAMP_DEPTH, 0.11, 0.4], [reach, 0.53, across]),
        CAR_COLORS.headlight,
      ),
      tint(
        box([LAMP_DEPTH, 0.14, 0.4], [-reach, 0.7, across]),
        CAR_COLORS.taillight,
      ),
    );
  }

  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
