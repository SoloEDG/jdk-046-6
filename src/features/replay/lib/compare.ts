import type { Voyage } from '../../../shared/document';
import { startTime } from '../model/playback';

export type CompareKey = 'legal' | 'counterfactual';

/** Start the replay on the interesting moment of each run. */
export function defaultCursor(voyage: Voyage): number {
  const dock = voyage.events.find(event => event.kind === 'dock');
  if (dock) return dock.time;
  const last = voyage.events.at(-1);
  if (last) return last.time;
  return startTime(voyage);
}

export const compareKeys: CompareKey[] = ['legal', 'counterfactual'];
