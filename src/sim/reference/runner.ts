import { DEFAULT_PHYSICS_CONFIG, DEFAULT_VEHICLE_CONFIG } from '../config';
import { evaluateParking, ParkingTracker } from '../parking';
import { mirrorInput } from '../scenario/mirror';
import type { Scenario } from '../scenario/types';
import { Simulation } from '../simulation';
import type { InputFrame, VehicleState } from '../types';
import { frontAxle } from '../vehicle/kinematics';
import type {
  KeyEvent,
  ReferenceScript,
  ScriptResult,
  TrajectoryPoint,
} from './types';

function completeInput(input: Readonly<Partial<InputFrame>>): InputFrame {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    brake: false,
    center: false,
    ...input,
  };
}

/** Segment inputs replace one another; omitted controls are released. */
export function expandScript(script: ReferenceScript): InputFrame[] {
  return script.segments.flatMap((segment) => {
    if (!Number.isSafeInteger(segment.ticks) || segment.ticks <= 0) {
      throw new RangeError(
        'Script segment ticks must be positive safe integers',
      );
    }
    return Array.from({ length: segment.ticks }, () =>
      completeInput(segment.input),
    );
  });
}

export function mirrorScript(script: ReferenceScript): ReferenceScript {
  const id = script.id.endsWith('-right')
    ? `${script.id.slice(0, -6)}-left`
    : script.id.endsWith('-left')
      ? `${script.id.slice(0, -5)}-right`
      : script.id;
  return {
    id,
    segments: script.segments.map((segment) => ({
      ticks: segment.ticks,
      input: mirrorInput(completeInput(segment.input)),
      ...(segment.event ? { event: { ...segment.event } } : {}),
    })),
  };
}

function trajectoryPoint(state: VehicleState): TrajectoryPoint {
  return {
    rear: { x: state.pose.x, y: state.pose.y },
    front: frontAxle(state.pose, DEFAULT_VEHICLE_CONFIG.wheelbase),
    state,
  };
}

/** Replay every input using the same fixed-step physics and parking rules. */
export function runScript(
  scenario: Scenario,
  script: ReferenceScript,
): ScriptResult {
  const frames = expandScript(script);
  const simulation = new Simulation(
    { vehicle: DEFAULT_VEHICLE_CONFIG, physics: DEFAULT_PHYSICS_CONFIG },
    { pose: scenario.startPose, gear: scenario.startGear, v: 0, delta: 0 },
    { centerAllowed: true, obstacles: scenario.obstacles },
  );
  const tracker = new ParkingTracker();
  const trajectory = [trajectoryPoint(simulation.state)];
  const labels = new Map<
    number,
    NonNullable<ReferenceScript['segments'][number]['event']>
  >();
  let startTick = 0;
  for (const segment of script.segments) {
    if (segment.event) labels.set(startTick, segment.event);
    startTick += segment.ticks;
  }
  const events: KeyEvent[] = [];
  let collisions = 0;
  let parked = false;
  let parkingCheck = evaluateParking(scenario, simulation.state, false);
  for (const frame of frames) {
    const label = labels.get(simulation.tick);
    if (label)
      events.push({
        ...label,
        tick: simulation.tick,
        pose: simulation.state.pose,
      });
    const result = simulation.step(frame);
    collisions += result.events.filter(
      (event) => event.type === 'COLLISION',
    ).length;
    parkingCheck = evaluateParking(scenario, result.state, result.inContact);
    parked = tracker.update(parkingCheck).parked;
    trajectory.push(trajectoryPoint(result.state));
  }
  return { frames, trajectory, events, parked, collisions, parkingCheck };
}
