import type { TowPlan } from '../../../shared/document';

/** Home port for every salvage run. */
export const HOME = 'dawn' as const;

export const FUEL_CAPACITY = 95;
export const SHIP_MASS = 12;
export const SATELLITE_MASS = 9;

/** Fuel burnt per unit of delta-v per tonne of ship. */
export const FUEL_PER_DV = .29;

/** Hard limits of the winch and the soft tether. */
export const MIN_ROPE = 3.2;
export const PAYOUT_RATE = 14;
export const TETHER_REACH = 8;

/** Berth envelope around Dawn. */
export const RING_RADIUS = 4.5;
export const RING_SPEED = 2.4;

/** Fraction of the closing speed the damped rope absorbs per contact. */
export const TETHER_DAMPING = .12;

/** Simulation tick and interior substepping for the soft tether. */
export const STEP = .5;
export const SUBSTEPS = 4;

export const INITIAL_PLAN: TowPlan = {
  wait: 0, coast: 28, rope: 30, reelAt: 20, reelDur: 6,
  returnAt: 36, returnDur: 44, guidedBrake: true,
};
