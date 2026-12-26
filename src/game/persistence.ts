import type { Language } from '../i18n/i18n';
import type { Evaluation } from '../sim/evaluation';
import { listScenarios } from '../sim/scenario/catalog';
import { clampMirrorTilt, MIRROR_TILT } from './mirrorTilt';
import type { Mode } from './modes';

export const STORAGE_KEY = 'parkingAcademy.v1';
/** Selector order: challenge sits to the right of exam (FR-29). */
export const MODES: readonly Mode[] = [
  'guided',
  'practice',
  'exam',
  'challenge',
];
/** Kept apart from progress so resetting progress keeps them. */
export const PREFERENCES_KEY = 'parkingAcademy.preferences.v1';
/** A mirror adjustment, not progress: it survives a reset too. */
export const MIRROR_TILT_KEY = 'parkingAcademy.mirrorTilt.v1';
export interface Preferences {
  sensors: boolean;
  sensorSound: boolean;
  collisionSound: boolean;
  /** Minimap of the driver view. */
  minimap: boolean;
}
const defaultPreferences = (): Preferences => ({
  sensors: true,
  sensorSound: true,
  collisionSound: true,
  minimap: true,
});
export interface BestResult extends Evaluation {
  readonly date: string;
}
export interface ProgressData {
  language: Language;
  lastMode: Mode;
  best: Record<string, Partial<Record<Mode, BestResult>>>;
}
const defaults = (): ProgressData => ({
  language: 'es',
  lastMode: 'guided',
  best: {},
});
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validResult(value: unknown): value is BestResult {
  return (
    object(value) &&
    ['CORRECT', 'COMPLETED_WITH_ERRORS', 'NOT_COMPLETED'].includes(
      String(value.outcome),
    ) &&
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    value.score >= 0 &&
    value.score <= 100 &&
    typeof value.date === 'string' &&
    Number.isFinite(Date.parse(value.date))
  );
}
/** Storage is optional: blocked access and quota errors never interrupt play. */
export class Persistence {
  private data = defaults();
  private prefs = defaultPreferences();
  private tilt: number = MIRROR_TILT.default;
  private storage: Pick<Storage, 'getItem' | 'setItem'> | undefined;
  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = storage ?? window.localStorage;
      this.loadPreferences(this.storage);
      this.loadMirrorTilt(this.storage);
      const raw = this.storage.getItem(STORAGE_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (
        !object(parsed) ||
        !['es', 'en'].includes(String(parsed.language)) ||
        !MODES.includes(parsed.lastMode as Mode) ||
        !object(parsed.best)
      )
        return;
      const best: ProgressData['best'] = {};
      for (const [id, results] of Object.entries(parsed.best)) {
        if (
          !listScenarios().some((scenario) => scenario.id === id) ||
          !object(results)
        )
          return;
        const modes: Partial<Record<Mode, BestResult>> = {};
        for (const [mode, result] of Object.entries(results)) {
          if (!MODES.includes(mode as Mode) || !validResult(result)) return;
          modes[mode as Mode] = {
            outcome: result.outcome,
            score: result.score,
            date: result.date,
          };
        }
        best[id] = modes;
      }
      this.data = {
        language: parsed.language as Language,
        lastMode: parsed.lastMode as Mode,
        best,
      };
    } catch {
      /* Missing or corrupt storage uses defaults. */
    }
  }
  private loadPreferences(storage: Pick<Storage, 'getItem'>): void {
    try {
      const raw = storage.getItem(PREFERENCES_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (!object(parsed)) return;
      for (const key of [
        'sensors',
        'sensorSound',
        'collisionSound',
        'minimap',
      ] as const)
        if (typeof parsed[key] === 'boolean') this.prefs[key] = parsed[key];
    } catch {
      /* Corrupt preferences use defaults. */
    }
  }
  private loadMirrorTilt(storage: Pick<Storage, 'getItem'>): void {
    try {
      const raw = storage.getItem(MIRROR_TILT_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      // Out-of-range values are not ours: use the default, do not clamp.
      if (typeof parsed === 'number' && clampMirrorTilt(parsed) === parsed)
        this.tilt = parsed;
    } catch {
      /* Corrupt storage uses the default. */
    }
  }
  /** Side mirror tilt in degrees (FR-28). */
  get mirrorTilt(): number {
    return this.tilt;
  }
  setMirrorTilt(degrees: number): void {
    this.tilt = clampMirrorTilt(degrees);
    try {
      this.storage?.setItem(MIRROR_TILT_KEY, JSON.stringify(this.tilt));
    } catch {
      /* Keep the in-memory value. */
    }
  }
  get preferences(): Readonly<Preferences> {
    return this.prefs;
  }
  setPreference(key: keyof Preferences, value: boolean): void {
    this.prefs = { ...this.prefs, [key]: value };
    try {
      this.storage?.setItem(PREFERENCES_KEY, JSON.stringify(this.prefs));
    } catch {
      /* Keep in-memory preferences. */
    }
  }
  load(): ProgressData {
    return structuredClone(this.data);
  }
  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* Keep in-memory progress. */
    }
  }
  setLanguage(language: Language): void {
    this.data.language = language;
    this.save();
  }
  setLastMode(mode: Mode): void {
    this.data.lastMode = mode;
    this.save();
  }
  saveBest(id: string, mode: Mode, result: BestResult): void {
    if (
      !listScenarios().some((scenario) => scenario.id === id) ||
      !validResult(result)
    )
      return;
    const previous = this.data.best[id]?.[mode];
    if (previous && previous.score >= result.score) return;
    this.data.best[id] = { ...this.data.best[id], [mode]: { ...result } };
    this.save();
  }
  resetProgress(): void {
    const language = this.data.language;
    this.data = defaults();
    this.data.language = language;
    this.save();
  }
}
