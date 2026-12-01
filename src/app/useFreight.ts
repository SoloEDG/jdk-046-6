import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TowPlan, Voyage } from '../shared/document';
import { searchPlans, referenceRuns, type ReferencePair } from '../features/maneuvers/lib/burns';
import { previewPlan, type Preview } from '../features/maneuvers/lib/preview';
import { endTime, playbackTime, startTime } from '../features/replay';
import { defaultCursor, type CompareKey } from '../features/replay/lib/compare';
import { initialSession, refuel, settleVoyage, type Session } from './operations';

export function useFreight() {
  const [session, setSession] = useState<Session>(initialSession);
  const [flight, setFlight] = useState<Voyage | null>(null);
  const [clock, setClock] = useState(0);
  const [compare, setCompare] = useState<CompareKey>('counterfactual');
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const preview: Preview = useMemo(
    () => previewPlan(session.plan, session.time, session.fuel),
    [session.plan, session.time, session.fuel],
  );

  // Both replay tabs share one epoch and one plan, so their burns line up and
  // the only difference is the winch. A flown run is settled separately.
  const pair: ReferencePair = useMemo(() => referenceRuns(0, initialSession.fuel), []);

  useEffect(() => {
    if (!flight) return;
    const start = performance.now();
    const t0 = startTime(flight);
    let animation = 0;
    const advance = (now: number) => {
      const time = playbackTime(flight, t0 + (now - start) * .03);
      setClock(time);
      if (time < endTime(flight)) animation = requestAnimationFrame(advance);
      else {
        setSession(current => settleVoyage(current, flight));
        setFlight(null);
      }
    };
    animation = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animation);
  }, [flight]);

  useEffect(() => {
    if (!playing || flight) return;
    const voyage = pair[compare];
    let previous = performance.now();
    let animation = 0;
    const advance = (now: number) => {
      const elapsed = (now - previous) * .02;
      previous = now;
      setCursor(value => playbackTime(voyage, (value ?? startTime(voyage)) + elapsed));
      animation = requestAnimationFrame(advance);
    };
    animation = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animation);
  }, [playing, compare, pair, flight]);

  useEffect(() => {
    if (cursor !== null && cursor >= endTime(pair[compare])) setPlaying(false);
  }, [cursor, compare, pair]);

  const edit = useCallback((action: (current: Session) => Session) => {
    if (flight) return;
    setSession(action);
  }, [flight]);

  const seek = useCallback((value: number | null) => {
    setPlaying(false);
    setCursor(value);
  }, []);

  const launch = () => {
    if (flight || preview.trace.voyage.result !== 'salvaged') return;
    const voyage: Voyage = { ...preview.trace.voyage, id: session.voyages + 1, source: 'log' };
    setPlaying(false);
    setCursor(null);
    setClock(startTime(voyage));
    setFlight(voyage);
  };

  const suggest = () => {
    const found = searchPlans({ startedAt: session.time, fuel: session.fuel });
    found.sort((a, b) => a.fuelUsed - b.fuelUsed);
    if (found[0]) edit(current => ({ ...current, plan: found[0].plan }));
  };

  const plan = (next: TowPlan) => {
    seek(null);
    edit(current => ({ ...current, plan: next }));
  };

  return {
    session, flight, clock, cursor, playing, preview, pair, compare,
    compareTo: (key: CompareKey) => {
      setPlaying(false);
      setCompare(key);
      setCursor(defaultCursor(pair[key]));
    },
    seek,
    play: () => {
      if (flight) return;
      const voyage = pair[compare];
      if (cursor === null || cursor >= endTime(voyage)) setCursor(startTime(voyage));
      setPlaying(!playing);
    },
    plan,
    suggest,
    launch,
    fuel: () => edit(refuel),
    reset: () => edit(() => initialSession),
  };
}
