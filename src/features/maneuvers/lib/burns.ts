import type { TowPlan, Voyage } from '../../../shared/document';
import { simulateTow } from './tow';

interface Input {
  startedAt: number;
  fuel: number;
}

export interface Candidate {
  plan: TowPlan;
  fuelUsed: number;
  dockAt: number | null;
}

export function flyPlan(plan: TowPlan, { startedAt, fuel }: Input): Candidate | null {
  const { voyage } = simulateTow({ id: 0, source: 'reference', plan, startedAt, fuel });
  if (voyage.result !== 'salvaged') return null;
  return { plan, fuelUsed: voyage.fuelUsed, dockAt: voyage.dockAt };
}

/**
 * Winch programmes that were verified to dock on a flat geometry. Different
 * start times only shift the phase between the port and the derelict, which
 * the parked wait and intercept coast absorb.
 */
const PROGRAMS: readonly Omit<TowPlan, 'wait' | 'coast' | 'guidedBrake'>[] = [
  { rope: 30, reelAt: 8, reelDur: 12, returnAt: 32, returnDur: 48 },
  { rope: 34, reelAt: 12, reelDur: 15, returnAt: 28, returnDur: 44 },
  { rope: 26, reelAt: 12, reelDur: 6, returnAt: 24, returnDur: 40 },
  { rope: 22, reelAt: 4, reelDur: 12, returnAt: 24, returnDur: 48 },
  { rope: 38, reelAt: 8, reelDur: 9, returnAt: 24, returnDur: 44 },
  { rope: 34, reelAt: 8, reelDur: 6, returnAt: 36, returnDur: 44 },
  { rope: 30, reelAt: 16, reelDur: 9, returnAt: 32, returnDur: 40 },
  { rope: 22, reelAt: 8, reelDur: 15, returnAt: 28, returnDur: 52 },
  { rope: 38, reelAt: 20, reelDur: 6, returnAt: 40, returnDur: 52 },
  { rope: 26, reelAt: 20, reelDur: 15, returnAt: 40, returnDur: 52 },
  { rope: 18, reelAt: 0, reelDur: 15, returnAt: 20, returnDur: 32 },
  { rope: 22, reelAt: 4, reelDur: 9, returnAt: 20, returnDur: 32 },
];

/**
 * Small deterministic sweep. Waiting at the port is free, so it is part of
 * the search: without it some start times have no legal run at all because
 * the derelict is on the far side of its slow orbit.
 */
export function searchPlans({ startedAt, fuel }: Input): Candidate[] {
  const found: Candidate[] = [];
  for (let wait = 0; wait <= 56; wait += 4) {
    for (const coast of [16, 20, 24, 28, 32, 36, 40]) {
      for (const program of PROGRAMS) {
        const plan: TowPlan = { ...program, wait, coast, guidedBrake: true };
        const candidate = flyPlan(plan, { startedAt, fuel });
        if (candidate) found.push(candidate);
      }
    }
  }
  return found;
}

export interface ReferencePair {
  legal: Voyage;
  counterfactual: Voyage;
}

/**
 * Bundled flights for the replay fixture. Both runs use the same plan at the
 * same epoch: same transfer, same payed rope, same home burn, same rendezvous
 * burn. The only difference is whether the winch reeled at all. The extra
 * inward pull during the legal run's late reel leaves the satellite sitting
 * in the ring at 104 s, while the identical burn in the counterfactual fires
 * 1.5 s late against a satellite still moving outward — it sweeps the ring
 * above the speed limit and the recovery is lost.
 */
export const REFERENCE_LEGAL: TowPlan = {
  wait: 0, coast: 28, rope: 10, reelAt: 40, reelDur: 6,
  returnAt: 24, returnDur: 52, guidedBrake: true,
};
export const REFERENCE_MISS: TowPlan = {
  ...REFERENCE_LEGAL, reelAt: 12,
};

export function referenceRuns(startedAt: number, fuel: number): ReferencePair {
  return {
    legal: simulateTow({ id: 1, source: 'reference', plan: REFERENCE_LEGAL, startedAt, fuel }).voyage,
    counterfactual: simulateTow({ id: 2, source: 'reference', plan: REFERENCE_MISS, startedAt, fuel }).voyage,
  };
}
