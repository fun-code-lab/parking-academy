import type { EventRef, GuidancePredicate, GuidanceStep } from '../../guidance';
import type { KeyEventType } from '../../reference/types';
import type { Gear } from '../../types';

const event = (type: KeyEventType, index = 0): EventRef => ({
  event: type,
  index,
});
const all = (...conditions: GuidancePredicate[]): GuidancePredicate => ({
  kind: 'all',
  conditions,
});
// Leads allow for a person's reaction time, so the next hint arrives in time.
const reached = (eventRef: EventRef, lead = 0.1): GuidancePredicate => ({
  kind: 'reachedPoint',
  eventRef,
  lead,
});
const stoppedAt = (eventRef: EventRef): GuidancePredicate => ({
  kind: 'stoppedAt',
  eventRef,
  tolerance: 0.3,
});
const gear = (value: Gear): GuidancePredicate => ({
  kind: 'gearIs',
  gear: value,
});
const centred: GuidancePredicate = { kind: 'steerCentred', tolerance: 0.01 };
const stopped: GuidancePredicate = { kind: 'stopped' };
const aligned: GuidancePredicate = { kind: 'headingErrorBelow', degrees: 5 };
const lock = (side: 'left' | 'right'): GuidancePredicate => ({
  kind: 'steerAtLeast',
  fraction: 1,
  side,
});
const step = (
  hintKey: string,
  marker: EventRef,
  completeWhen: GuidancePredicate,
): GuidanceStep => structuredClone({ hintKey, marker, completeWhen });

function finish(stop: EventRef): GuidanceStep[] {
  return [
    step(
      'hint.stop',
      stop,
      all(stopped, centred, aligned, { kind: 'insideSpot' }),
    ),
    { hintKey: 'hint.complete' },
  ];
}

/** One forward arc, shared by perpendicular and angled bays. */
export function forwardGuidance(approachKey: string): GuidanceStep[] {
  const turn = event('START_TURN');
  const straighten = event('STRAIGHTEN');
  const stop = event('STOP');
  return [
    step(approachKey, turn, all(gear('D'), reached(turn, 0.3))),
    step('hint.turn.forward.right', straighten, all(gear('D'), lock('right'))),
    step('hint.continue.forward', straighten, reached(straighten, 0.5)),
    step('hint.straighten.forward', stop, centred),
    step('hint.enter.forward', stop, all(gear('D'), reached(stop, 0.3))),
    ...finish(stop),
  ];
}

/** Pass the bay, stop, select reverse and follow a single arc. */
export function reverseGuidance(approachKey: string): GuidanceStep[] {
  const approachStop = event('STOP');
  const reverse = event('GEAR_R');
  const turn = event('START_TURN');
  const straighten = event('STRAIGHTEN');
  const stop = event('STOP', 1);
  return [
    step(approachKey, approachStop, all(gear('D'), reached(approachStop, 0.8))),
    step('hint.approach.stop', reverse, stoppedAt(reverse)),
    step('hint.select.reverse', turn, gear('R')),
    step('hint.turn.reverse.right', straighten, all(gear('R'), lock('right'))),
    step('hint.continue.reverse', straighten, reached(straighten, 0.3)),
    step('hint.straighten.reverse', stop, centred),
    step('hint.enter.reverse', stop, all(gear('R'), reached(stop, 0.3))),
    ...finish(stop),
  ];
}

export function parallelGuidance(): GuidanceStep[] {
  const turn = event('START_TURN');
  const diagonal = event('STRAIGHTEN');
  const counter = event('COUNTER_STEER');
  const parallel = event('STRAIGHTEN', 1);
  const forward = event('GEAR_D');
  const stop = event('STOP');
  return [
    step('hint.select.reverse', event('GEAR_R'), gear('R')),
    step('hint.parallel.approach', turn, reached(turn, 0.8)),
    step('hint.approach.stop', turn, stoppedAt(turn)),
    step('hint.turn.reverse.right', diagonal, all(gear('R'), lock('right'))),
    step('hint.continue.reverse', diagonal, reached(diagonal, 0.3)),
    step('hint.parallel.diagonal', counter, all(centred, stopped)),
    step('hint.parallel.continue', counter, reached(counter, 0.3)),
    step('hint.counterSteer.left', parallel, all(gear('R'), lock('left'))),
    step('hint.parallel.align', parallel, reached(parallel, 0.3)),
    step('hint.parallel.straighten', forward, all(centred, stopped, aligned)),
    step('hint.select.forward', forward, gear('D')),
    step('hint.parallel.centre', stop, all(gear('D'), reached(stop, 0.3))),
    ...finish(stop),
  ];
}
