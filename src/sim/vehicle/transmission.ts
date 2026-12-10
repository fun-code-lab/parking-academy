import type { Gear, InputFrame, VehicleState } from '../types';

export type LongitudinalState = Readonly<Pick<VehicleState, 'v' | 'gear'>>;

export interface TransmissionUpdate {
  gear: Gear;
  gearChanged: boolean;
  action: 'brake' | 'accelerate' | 'coast';
}

/** Resolve pedals before updating speed so reversal always passes through zero. */
export function updateTransmission(
  { v, gear }: LongitudinalState,
  input: Readonly<InputFrame>,
): TransmissionUpdate {
  if (input.brake || (input.up && input.down)) {
    return { gear, gearChanged: false, action: 'brake' };
  }

  const requestedGear = input.up ? 'D' : input.down ? 'R' : undefined;
  if (requestedGear === undefined) {
    return { gear, gearChanged: false, action: 'coast' };
  }
  if (requestedGear === gear) {
    return { gear, gearChanged: false, action: 'accelerate' };
  }
  if (v !== 0) {
    return { gear, gearChanged: false, action: 'brake' };
  }
  return { gear: requestedGear, gearChanged: true, action: 'accelerate' };
}
