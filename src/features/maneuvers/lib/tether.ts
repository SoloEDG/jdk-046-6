import type { TetherState } from '../../../shared/document';
import { MIN_ROPE } from '../model/constants';

/**
 * The soft tether is a distance constraint with a little give. Its commanded
 * length follows the winch programme; the line only pulls when the two ends
 * are actually farther apart than that length, and then it is an equal and
 * opposite impulse on both bodies — the tug's engine changes both velocities.
 */
export interface LineLimit {
  length: number;
  reeling: boolean;
  /** Time it takes to pay the line out from the lock-on separation. */
  payoutEnd: number;
}

export function lineSchedule(plan: { rope: number; reelAt: number; reelDur: number }, attachTime: number, separation: number, payoutRate: number) {
  const from = Math.min(plan.rope, separation);
  const payoutEnd = attachTime + Math.max(0, plan.rope - from) / payoutRate;
  const reelStart = Math.max(attachTime + plan.reelAt, payoutEnd);
  const reelEnd = reelStart + Math.max(plan.reelDur, 1e-9);
  return { from, payoutEnd, reelStart, reelEnd };
}

export function lineLimit(schedule: ReturnType<typeof lineSchedule>, plan: { rope: number; reelDur: number }, attachTime: number, time: number, rate: number): LineLimit {
  const { from, payoutEnd, reelStart, reelEnd } = schedule;
  if (time < payoutEnd - 1e-9) {
    return { length: Math.min(plan.rope, from + rate * (time - attachTime)), reeling: false, payoutEnd };
  }
  if (time < reelStart - 1e-9) return { length: plan.rope, reeling: false, payoutEnd };
  if (time < reelEnd - 1e-9) {
    const span = reelEnd - reelStart;
    const length = plan.rope - (plan.rope - MIN_ROPE) * ((time - reelStart) / span);
    return { length: Math.max(MIN_ROPE, length), reeling: true, payoutEnd };
  }
  return { length: MIN_ROPE, reeling: false, payoutEnd };
}

export const reelRate = (plan: { rope: number; reelDur: number }) => (plan.rope - MIN_ROPE) / Math.max(plan.reelDur, 1e-9);

/** The state to store per frame: attached flag, live length, whether it pulls. */
export function describeTether(attached: boolean, length: number, taut: boolean, reeling: boolean): TetherState {
  return { attached, length, taut, reeling };
}
