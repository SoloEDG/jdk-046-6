import type { BodyState, FlightFrame, PortId } from '../../../shared/document';
import { length, sub } from '../../../shared/geometry';
import { port, portState } from '../../orbits';

export interface Encounter {
  distance: number;
  speed: number;
}

export function encounter(body: BodyState, target: PortId, time: number): Encounter {
  const station = portState(target, time);
  return {
    distance: length(sub(body.position, station.position)),
    speed: length(sub(body.velocity, station.velocity)),
  };
}

export function withinRing(body: BodyState, target: PortId, time: number): boolean {
  const station = port(target);
  const { distance, speed } = encounter(body, target, time);
  return distance <= station.captureRadius && speed <= station.captureSpeed;
}

/** Both ends of the tether must satisfy the berth condition on the same tick. */
export function recovered(frame: FlightFrame, target: PortId): boolean {
  return frame.tether.attached && withinRing(frame.ship, target, frame.time) && withinRing(frame.satellite, target, frame.time);
}
