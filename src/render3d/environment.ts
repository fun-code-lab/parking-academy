import {
  BackSide,
  BufferAttribute,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
} from 'three';
import { palette } from '../render2d/palette';

/**
 * Cheap scenery generated in code, so the game ships no image files: a gradient
 * sky, a grainy asphalt texture and a soft contact shadow under each car.
 */
export const SKY_COLORS = Object.freeze({
  horizon: '#dce8f2',
  zenith: '#5f93d1',
});
/** Inside the mirror cameras' far plane, and well beyond the ground. */
export const SKY_RADIUS = 150;
/** Metres of ground covered by one repeat of the asphalt texture. */
export const ASPHALT_TILE = 3;
const ASPHALT_PIXELS = 256;
/** Lighter than the 2D map colour, so the car shadows stand out. */
const ASPHALT_LIFT = 20;
const SHADOW_PIXELS = 64;
/** Metres the shadow shows beyond each side of the car. */
export const SHADOW_MARGIN = 0.3;
const SHADOW_OPACITY = 0.7;

/** A dome whose vertex colours fade from the horizon to the zenith. */
export function createSky(): Mesh {
  const geometry = new SphereGeometry(SKY_RADIUS, 24, 16);
  const horizon = new Color(SKY_COLORS.horizon);
  const zenith = new Color(SKY_COLORS.zenith);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const up = Math.max(0, position.getY(i) / SKY_RADIUS);
    color.copy(horizon).lerp(zenith, Math.sqrt(up));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const sky = new Mesh(
    geometry,
    new MeshBasicMaterial({
      vertexColors: true,
      side: BackSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sky.name = 'sky';
  // Drawn first, so everything else paints over it.
  sky.renderOrder = -1;
  return sky;
}

/** Small deterministic generator: the same grain on every run. */
export function noise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Asphalt grain in the tone of the 2D map, repeated over a ground plane. */
export function createAsphaltTexture(
  groundWidth: number,
  groundDepth: number,
): DataTexture {
  const base = Number.parseInt(palette.asphalt.slice(1), 16);
  const rgb = [(base >> 16) & 255, (base >> 8) & 255, base & 255];
  const random = noise(20261211);
  const data = new Uint8Array(ASPHALT_PIXELS * ASPHALT_PIXELS * 4);
  for (let i = 0; i < data.length; i += 4) {
    const roll = random();
    // Fine grain, plus a few lighter and darker stones.
    const shift = roll > 0.985 ? 38 : roll < 0.02 ? -22 : (random() - 0.5) * 18;
    rgb.forEach((channel, index) => {
      data[i + index] = Math.max(
        0,
        Math.min(255, Math.round(channel + ASPHALT_LIFT + shift)),
      );
    });
    data[i + 3] = 255;
  }
  const texture = new DataTexture(data, ASPHALT_PIXELS, ASPHALT_PIXELS);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(groundWidth / ASPHALT_TILE, groundDepth / ASPHALT_TILE);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // Keeps the grain from smearing at the grazing angle seen by the driver.
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Alpha map of a soft-edged rectangle, shared by all car shadows. */
export function createShadowTexture(): DataTexture {
  const data = new Uint8Array(SHADOW_PIXELS * SHADOW_PIXELS * 4);
  const edge = (t: number): number => {
    // 0 at the border, 1 once well inside the footprint.
    const inside = Math.min(1, Math.min(t, 1 - t) / 0.2);
    return inside * inside * (3 - 2 * inside);
  };
  for (let y = 0; y < SHADOW_PIXELS; y++)
    for (let x = 0; x < SHADOW_PIXELS; x++) {
      const value = Math.round(
        255 * edge((x + 0.5) / SHADOW_PIXELS) * edge((y + 0.5) / SHADOW_PIXELS),
      );
      // The alpha map is read from the green channel.
      data.set([value, value, value, 255], (y * SHADOW_PIXELS + x) * 4);
    }
  const texture = new DataTexture(data, SHADOW_PIXELS, SHADOW_PIXELS);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createShadowMaterial(alphaMap: DataTexture): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: '#000000',
    alphaMap,
    transparent: true,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
  });
}

/** Flat quad for a footprint `length` (local x) by `width` (local z). */
export function createShadow(
  length: number,
  width: number,
  material: MeshBasicMaterial,
): Mesh {
  const geometry = new PlaneGeometry(
    length + 2 * SHADOW_MARGIN,
    width + 2 * SHADOW_MARGIN,
  );
  geometry.rotateX(-Math.PI / 2);
  return new Mesh(geometry, material);
}
