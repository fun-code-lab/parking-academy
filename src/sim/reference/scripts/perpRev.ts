import type { ReferenceScript } from '../types';

/** Default lot/vehicle at 60 Hz: pass the bay, stop, then one reverse arc. */
export const perpRevScript: ReferenceScript = {
  id: 'perp-rev-right',
  segments: [
    {
      ticks: 126,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.perpRev.approach' },
    },
    {
      ticks: 60,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpRev.approachStop' },
    },
    {
      ticks: 1,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.perpRev.reverse' },
    },
    {
      ticks: 45,
      input: { brake: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpRev.turn' },
    },
    { ticks: 336, input: { down: true } },
    {
      ticks: 45,
      input: { down: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.perpRev.straighten' },
    },
    { ticks: 100, input: { down: true } },
    {
      ticks: 90,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpRev.stop' },
    },
  ],
};
