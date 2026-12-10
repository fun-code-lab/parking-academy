import type { ReferenceScript } from '../types';

/** Default lot/vehicle at 60 Hz: wide approach and a single nose-in arc. */
export const perpFwdScript: ReferenceScript = {
  id: 'perp-fwd-right',
  segments: [
    {
      ticks: 113,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.perpFwd.approach' },
    },
    {
      ticks: 210,
      input: { up: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpFwd.turn' },
    },
    {
      ticks: 45,
      input: { up: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.perpFwd.straighten' },
    },
    { ticks: 49, input: { up: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpFwd.stop' },
    },
  ],
};
