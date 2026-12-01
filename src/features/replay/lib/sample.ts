import type { BodyState, FlightFrame, TetherState, TowPlan, Voyage } from '../../../shared/document';
import { clamp } from '../../../shared/time';

export const endTime = (voyage: Voyage) => voyage.frames.at(-1)!.time;
export const startTime = (voyage: Voyage) => voyage.frames[0].time;
export const playbackTime = (voyage: Voyage, time: number) => clamp(time, startTime(voyage), endTime(voyage));

const blendBody = (a: BodyState, b: BodyState, t: number): BodyState => ({
  position: { x: a.position.x + (b.position.x - a.position.x) * t, y: a.position.y + (b.position.y - a.position.y) * t },
  velocity: { x: a.velocity.x + (b.velocity.x - a.velocity.x) * t, y: a.velocity.y + (b.velocity.y - a.velocity.y) * t },
});

function blendTether(a: TetherState, b: TetherState, t: number): TetherState {
  if (a.attached !== b.attached) return t < .5 ? a : b;
  return {
    attached: a.attached,
    length: a.length + (b.length - a.length) * t,
    taut: t < .5 ? a.taut : b.taut,
    reeling: t < .5 ? a.reeling : b.reeling,
  };
}

export function sampleVoyage(voyage: Voyage, time: number): FlightFrame {
  const { frames } = voyage;
  const index = frames.findIndex(frame => frame.time >= time);
  if (index === -1) return frames.at(-1)!;
  const after = frames[index];
  if (index === 0 || after.time === time) return after;
  const before = frames[index - 1];
  const fraction = (time - before.time) / (after.time - before.time);
  return {
    time,
    ship: blendBody(before.ship, after.ship, fraction),
    satellite: blendBody(before.satellite, after.satellite, fraction),
    fuel: before.fuel + (after.fuel - before.fuel) * fraction,
    tether: blendTether(before.tether, after.tether, fraction),
  };
}
