/** Side mirror tilt in degrees, negative towards the ground (FR-28). */
export const MIRROR_TILT = Object.freeze({
  level: 0,
  lowest: -20,
  step: 3,
  default: -10,
});

export type MirrorTiltAction = 'mirrorUp' | 'mirrorDown' | 'mirrorReset';

export function clampMirrorTilt(degrees: number): number {
  if (!Number.isFinite(degrees)) return MIRROR_TILT.default;
  return Math.min(MIRROR_TILT.level, Math.max(MIRROR_TILT.lowest, degrees));
}

export function applyMirrorTilt(
  action: MirrorTiltAction,
  degrees: number,
): number {
  if (action === 'mirrorReset') return MIRROR_TILT.default;
  const step = action === 'mirrorUp' ? MIRROR_TILT.step : -MIRROR_TILT.step;
  return clampMirrorTilt(degrees + step);
}
