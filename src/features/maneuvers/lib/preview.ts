import type { TowPlan } from '../../../shared/document';
import { simulateTow } from './tow';
import type { TowTrace } from './tow';

export interface Preview {
  plan: TowPlan;
  trace: TowTrace;
  fuelCost: number;
  feasible: boolean;
}

/**
 * Flies the plan the same way the real run will be flown — tether physics
 * included — so the preview's fuel and dock time are the ones the tug needs.
 */
export function previewPlan(plan: TowPlan, startedAt: number, fuel: number): Preview {
  const trace = simulateTow({ id: 0, source: 'reference', plan, startedAt, fuel });
  return {
    plan,
    trace,
    fuelCost: trace.voyage.fuelUsed,
    feasible: trace.voyage.result === 'salvaged',
  };
}
