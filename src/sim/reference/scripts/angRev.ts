import type { ReferenceScript } from '../types';

/** Default lot/vehicle at 60 Hz: pass the bay, stop and reverse through one arc. */
export const angRevScript: ReferenceScript = {
  id: 'ang-rev-right',
  segments: [
    {
      ticks: 250,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.angRev.approach' },
    },
    {
      ticks: 60,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angRev.approachStop' },
    },
    {
      ticks: 1,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.angRev.reverse' },
    },
    {
      ticks: 45,
      input: { brake: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.angRev.turn' },
    },
    { ticks: 178, input: { down: true } },
    {
      ticks: 45,
      input: { down: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.angRev.straighten' },
    },
    { ticks: 387, input: { down: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angRev.stop' },
    },
  ],
};
