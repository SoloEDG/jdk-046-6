import type { BodyState, PortId } from '../../../shared/document';
import { length, sub } from '../../../shared/geometry';
import { port } from '../model/ports';
import { portState } from './ephemeris';

export interface BerthReadout {
  distance: number;
  speed: number;
  inside: boolean;
}

/** A body "meets the berth condition" only when it is inside the ring and slow enough. */
export function berth(body: BodyState, at: PortId, time: number): BerthReadout {
  const station = portState(at, time);
  const distance = length(sub(body.position, station.position));
  const speed = length(sub(body.velocity, station.velocity));
  const ring = port(at);
  return { distance, speed, inside: distance <= ring.captureRadius && speed <= ring.captureSpeed };
}
