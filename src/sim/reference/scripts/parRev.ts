import type { ReferenceScript } from '../types';

/** Default lot/vehicle at 60 Hz: two reverse arcs and a short forward correction. */
export const parRevScript: ReferenceScript = {
  id: 'par-rev-right',
  segments: [
    {
      ticks: 75,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.parRev.reverse' },
    },
    { ticks: 30, input: { brake: true } },
    {
      ticks: 45,
      input: { brake: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.parRev.turn' },
    },
    { ticks: 181, input: { down: true } },
    {
      ticks: 45,
      input: { brake: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.parRev.diagonal' },
    },
    { ticks: 30, input: { down: true } },
    {
      ticks: 45,
      input: { brake: true, left: true },
      event: { type: 'COUNTER_STEER', captionKey: 'ref.parRev.counterSteer' },
    },
    { ticks: 181, input: { down: true } },
    {
      ticks: 45,
      input: { brake: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.parRev.parallel' },
    },
    {
      ticks: 78,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.parRev.correction' },
    },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.parRev.stop' },
    },
  ],
};
