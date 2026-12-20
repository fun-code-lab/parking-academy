import type { ReferenceScript } from '../types';
import { perpRevScript } from './perpRev';
import { perpFwdScript } from './perpFwd';
import { parRevScript } from './parRev';
import { angFwdScript } from './angFwd';
import { angRevScript } from './angRev';

export { CHALLENGE_REFERENCE_SCRIPTS } from './challenge';

/** Only right-hand scripts are authored; the registry mirrors them. */
export const REFERENCE_SCRIPTS: readonly ReferenceScript[] = [
  perpRevScript,
  perpFwdScript,
  parRevScript,
  angFwdScript,
  angRevScript,
];
