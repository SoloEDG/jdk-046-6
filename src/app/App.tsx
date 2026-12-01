import { Fuel, Orbit, RotateCcw } from 'lucide-react';
import { RESULT_LABEL } from '../shared/document';
import { round } from '../shared/geometry';
import { FUEL_CAPACITY, PlanPanel, SalvagePanel } from '../features/maneuvers';
import { OrbitPanel } from '../features/orbits';
import { ReplayPanel } from '../features/replay';
import { sampleVoyage } from '../features/replay/lib/sample';
import { useFreight } from './useFreight';

export function App() {
  const game = useFreight();
  const { session, flight, cursor, preview, pair, compare } = game;
  const replaying = cursor !== null && !flight;
  const liveFrame = flight
    ? sampleVoyage(flight, game.clock)
    : replaying
      ? sampleVoyage(pair[compare], cursor)
      : preview.trace.voyage.frames[0];
  const frame = liveFrame;
  const voyage = flight ?? pair[compare];
  const trail = flight
    ? [...flight.frames.filter(point => point.time < frame.time), frame]
    : replaying
      ? [...voyage.frames.filter(point => point.time <= frame.time), frame]
      : preview.trace.voyage.frames;
  const bounds = flight || replaying ? voyage.frames : preview.trace.voyage.frames;
  const mode = flight ? '拖曳进行中' : replaying ? '航程回放' : '拖曳预览';
  const forecast = !flight && !replaying;
  return <main className="workspace">
    <header className="top">
      <div className="brand"><Orbit size={30} /><div><span>ORBITAL SALVAGE</span><h1>远星拖航</h1><small className="tagline">失效卫星回收作业</small></div></div>
      <div className="telemetry">
        <div><span>作业状态</span><strong>{flight ? '航行中' : replaying ? '回放' : '待命'}</strong></div>
        <div><span>储备燃料</span><strong>{round(frame.fuel)} u</strong></div>
        <div><span>回收赏金</span><strong>{session.credits} CR</strong></div>
        <div><span>回收 / 出动</span><strong>{session.salvaged} / {session.voyages}</strong></div>
        <button title="站内补给，耗时 6" disabled={Boolean(flight) || session.fuel >= FUEL_CAPACITY} onClick={game.fuel}><Fuel size={16} /> 补给</button>
        <button aria-label="重开" title="重开" disabled={Boolean(flight)} onClick={game.reset}><RotateCcw size={16} /></button>
      </div>
    </header>
    <div className="grid">
      <div className="column">
        <OrbitPanel mode={mode} time={frame.time} target="dawn" frame={frame} trail={trail} bounds={bounds}
          forecast={forecast} origin="dawn" satellitePresent={!session.recovered || Boolean(flight) || replaying} />
        <PlanPanel plan={session.plan} preview={preview} fuel={session.fuel} locked={Boolean(flight)}
          recovered={session.recovered} onPlan={game.plan} onSuggest={game.suggest} onLaunch={game.launch} />
        {session.archive[0] && <div className="last-result">上一趟作业 <strong className={session.archive[0].result === 'salvaged' ? 'mint' : 'rose'}>
          {RESULT_LABEL[session.archive[0].result]}</strong> · 耗油 {round(session.archive[0].fuelUsed)} u</div>}
      </div>
      <aside className="column">
        <SalvagePanel frame={frame} mode={mode} recovered={session.recovered && !flight && !replaying} />
        <ReplayPanel pair={pair} compare={compare} cursor={cursor} playing={game.playing} locked={Boolean(flight)}
          onCompare={game.compareTo} onSeek={game.seek} onPlay={game.play} />
      </aside>
    </div>
  </main>;
}
