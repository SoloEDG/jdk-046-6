import type { Vec } from './geometry';

export type PortId = 'dawn' | 'jade' | 'ember';

/** Everything the tug can choreograph around the derelict satellite. */
export interface TowPlan {
  /** Coast at the home port before the intercept burn. */
  wait: number;
  /** Flight time between the intercept burn and the satellite. */
  coast: number;
  /** Maximum length of soft tether paid out when the line locks on. */
  rope: number;
  /** Seconds after lock-on before the winch starts pulling. */
  reelAt: number;
  /** Seconds the winch needs to shorten the tether to its minimum. */
  reelDur: number;
  /** Seconds after lock-on before the tug burns for home. */
  returnAt: number;
  /** Coast time of the homeward leg. */
  returnDur: number;
  /** Match the port velocity on arrival instead of barrelling through. */
  guidedBrake: boolean;
}

export interface BodyState {
  position: Vec;
  velocity: Vec;
}

export interface TetherState {
  attached: boolean;
  /** Commanded tether length; the rope can be slack inside this limit. */
  length: number;
  /** True when the rope is at its limit and pulling on both ends. */
  taut: boolean;
  reeling: boolean;
}

export interface FlightFrame {
  time: number;
  ship: BodyState;
  satellite: BodyState;
  fuel: number;
  tether: TetherState;
}

export type EventTag = 'shipFirst' | 'sweep' | 'tetherMissed';

export interface FlightEvent {
  time: number;
  kind: 'launch' | 'attach' | 'reel' | 'burn' | 'warn' | 'dock' | 'miss';
  label: string;
  detail: string;
  tag?: EventTag;
}

export type VoyageResult = 'salvaged' | 'missed' | 'outOfFuel' | 'incomplete';

export const RESULT_LABEL: Record<VoyageResult, string> = {
  salvaged: '回收成功',
  missed: '未能回收',
  outOfFuel: '燃料不足',
  incomplete: '船只入环',
};

export interface Voyage {
  id: number;
  /** Reference runs ship with the game; log runs are flown by the player. */
  source: 'reference' | 'log';
  startedAt: number;
  initialFuel: number;
  plan: TowPlan;
  frames: readonly FlightFrame[];
  events: readonly FlightEvent[];
  result: VoyageResult;
  reason: string;
  reward: number;
  fuelUsed: number;
  dockAt: number | null;
  closest: { distance: number; speed: number };
}

export interface Ship {
  port: PortId;
  fuel: number;
}
