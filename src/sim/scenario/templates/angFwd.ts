import type { Scenario } from '../types';
import {
  createAngledRight,
  DEFAULT_ANGLED_GEOMETRY,
  type AngledGeometry,
} from './angled';

export function createAngFwdRight(
  geometry: AngledGeometry = DEFAULT_ANGLED_GEOMETRY,
): Scenario {
  return createAngledRight('forward', geometry);
}
