import type { MirrorStatus } from '../render3d/mirrors';
import type { SensorReading } from '../sim/sensors';
import type { VehicleState } from '../sim/types';
import type { EvaluationOutcome } from '../sim/evaluation';
import type { GameLoop } from './loop';
import { MIRROR_TILT } from './mirrorTilt';
import type { Mode, Session, View } from './session';

/** Values that only the first-person renderer knows. */
export interface FirstPersonProbe {
  mirrorsActive?: () => false | readonly MirrorStatus[];
  rearCameraVisible?: () => boolean;
  mirrorTilt?: () => number;
}

export function installTestHooks(
  session: Session,
  loop: GameLoop,
  onLoad?: () => void,
  probe: FirstPersonProbe = {},
): void {
  if (new URLSearchParams(window.location.search).get('testHooks') !== '1') {
    delete window.__parkingAcademy;
    return;
  }
  window.__parkingAcademy = {
    getState: () => {
      const state = session.simulation.state;
      return {
        ready: true as const,
        pose: state.pose,
        speed: state.v,
        gear: state.gear,
        delta: state.delta,
        mode: session.mode,
        scenarioId: session.scenario.id,
        bounds: { ...session.scenario.bounds },
        target: session.scenario.target.polygon.map(({ x, y }) => ({ x, y })),
        view: session.view,
        collisions: session.collisions,
        parked: session.parked,
        outcome: session.outcome,
        hintKey: session.hintKey,
        rearCameraVisible: probe.rearCameraVisible?.() ?? false,
        mirrorsActive: probe.mirrorsActive?.() ?? false,
        mirrorTilt: probe.mirrorTilt?.() ?? MIRROR_TILT.default,
        tick: session.simulation.tick,
        elapsed: session.elapsed,
        paused: session.paused,
      };
    },
    loadScenario: (id: string, mode: Mode) => {
      session.loadScenario(id, mode);
      onLoad?.();
      loop.resetClock();
      loop.stepTicks(0);
    },
    setVehicleState: (state: VehicleState) => {
      session.setVehicleState(state);
      onLoad?.();
      loop.resetClock();
      loop.stepTicks(0);
    },
    setManualClock: (on: boolean) => {
      loop.setManualClock(on);
    },
    getParkingSensors: () => session.parkingSensors,
    stepTicks: (n: number) => {
      loop.stepTicks(n);
    },
  };
}
export interface TestHooks {
  getState: () => {
    ready: true;
    pose: { x: number; y: number; theta: number };
    speed: number;
    gear: 'D' | 'R';
    delta: number;
    mode: Mode;
    scenarioId: string;
    /** Manoeuvring area of the loaded geometry, smaller in challenge mode. */
    bounds: { minX: number; maxX: number; minY: number; maxY: number };
    target: { x: number; y: number }[];
    view: View;
    collisions: number;
    parked: boolean;
    outcome: EvaluationOutcome | null;
    hintKey: string | null;
    rearCameraVisible: boolean;
    /** False outside the first-person view, else the mirrors with their last render tick. */
    mirrorsActive: false | readonly MirrorStatus[];
    /** Side mirror tilt in degrees, negative towards the ground. */
    mirrorTilt: number;
    tick: number;
    elapsed: number;
    paused: boolean;
  };
  loadScenario: (id: string, mode: Mode) => void;
  setVehicleState: (state: VehicleState) => void;
  setManualClock: (on: boolean) => void;
  /** Null when the sensors are off (exam mode or Settings). */
  getParkingSensors: () => readonly SensorReading[] | null;
  stepTicks: (n: number) => void;
}
declare global {
  interface Window {
    __parkingAcademy?: TestHooks;
  }
}
