export function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function radiansToDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Wrap a finite angle to (-PI, PI]. */
export function normalizeAngle(angle: number): number {
  const turn = 2 * Math.PI;
  const wrapped = angle % turn;
  if (wrapped <= -Math.PI) return wrapped + turn;
  if (wrapped > Math.PI) return wrapped - turn;
  return wrapped === 0 ? 0 : wrapped;
}

/** Signed shortest rotation from `from` to `to`. */
export function angleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}
