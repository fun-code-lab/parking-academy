import type { ReferenceScript } from '../types';

/** Default lot/vehicle at 60 Hz: approach, turn 45 degrees, then enter straight. */
export const angFwdScript: ReferenceScript = {
  id: 'ang-fwd-right',
  segments: [
    {
      ticks: 90,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.angFwd.approach' },
    },
    {
      ticks: 109,
      input: { up: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.angFwd.turn' },
    },
    {
      ticks: 45,
      input: { up: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.angFwd.straighten' },
    },
    { ticks: 143, input: { up: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angFwd.stop' },
    },
  ],
};
