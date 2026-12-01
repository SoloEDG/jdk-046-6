import type { TowPlan, Voyage } from '../shared/document';
import { INITIAL_PLAN } from '../features/maneuvers';

export interface Session {
  time: number;
  fuel: number;
  /** Completed launches, successful or not. */
  voyages: number;
  /** Recoveries that satisfied the double berth condition. */
  salvaged: number;
  credits: number;
  plan: TowPlan;
  archive: Voyage[];
  /** The derelict has been recovered this session. */
  recovered: boolean;
}

export const START_FUEL = 95;

export const initialSession: Session = {
  time: 0, fuel: START_FUEL, voyages: 0, salvaged: 0, credits: 0,
  plan: INITIAL_PLAN, archive: [], recovered: false,
};

export function settleVoyage(session: Session, voyage: Voyage): Session {
  const last = voyage.frames.at(-1)!;
  return {
    ...session,
    time: last.time,
    fuel: Math.max(0, last.fuel),
    voyages: session.voyages + 1,
    salvaged: session.salvaged + (voyage.result === 'salvaged' ? 1 : 0),
    credits: session.credits + voyage.reward,
    recovered: session.recovered || voyage.result === 'salvaged',
    archive: [voyage, ...session.archive].slice(0, 6),
  };
}

export function refuel(session: Session): Session {
  if (session.fuel >= START_FUEL) return session;
  return { ...session, time: session.time + 6, fuel: START_FUEL };
}
