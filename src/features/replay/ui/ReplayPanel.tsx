import { History, Pause, Play, Rewind, Scale } from 'lucide-react';
import type { Voyage } from '../../../shared/document';
import { RESULT_LABEL } from '../../../shared/document';
import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { sampleVoyage } from '../lib/sample';
import { compareKeys, type CompareKey } from '../lib/compare';
import { endTime, startTime } from '../model/playback';
import { FlightEvents } from './FlightEvents';

interface Props {
  pair: { legal: Voyage; counterfactual: Voyage };
  compare: CompareKey;
  cursor: number | null;
  playing: boolean;
  locked: boolean;
  onCompare: (key: CompareKey) => void;
  onSeek: (time: number | null) => void;
  onPlay: () => void;
}

const TITLE: Record<CompareKey, string> = {
  legal: '合法回收',
  counterfactual: '收绳时机错误',
};

export function ReplayPanel({ pair, compare, cursor, playing, locked, onCompare, onSeek, onPlay }: Props) {
  const voyage = pair[compare];
  const time = cursor ?? endTime(voyage);
  const sample = sampleVoyage(voyage, time);
  const dock = voyage.events.find(event => event.kind === 'dock');
  const burn = voyage.events.find(event => event.kind === 'burn' && event.label.includes('交会'));
  const other = pair[compare === 'legal' ? 'counterfactual' : 'legal'];
  const otherBurn = other.events.find(event => event.kind === 'burn' && event.label.includes('交会'));
  const returnBurn = voyage.events.find(event => event.kind === 'burn' && event.label.includes('返航'));
  const reel = voyage.events.find(event => event.kind === 'reel');
  const otherReel = other.events.find(event => event.kind === 'reel');
  return <section className="panel">
    <div className="panel-head"><h2><History size={16} /> 航程回放</h2><span className="meta">REF · {compare === 'legal' ? 'A' : 'B'}</span></div>
    <div className="panel-body">
      <div className="compare-tabs" role="tablist" aria-label="对照运行">
        {compareKeys.map(key => <button key={key} role="tab" aria-selected={compare === key}
          className={compare === key ? 'selected' : ''} disabled={locked && compare !== key}
          onClick={() => onCompare(key)}>{TITLE[key]}</button>)}
      </div>
      <div className={'compare-summary ' + (voyage.result === 'salvaged' ? 'good' : 'bad')}>
        <strong>{RESULT_LABEL[voyage.result]}</strong>
        <span>{voyage.result === 'salvaged' ? '双端在 ' + formatTime(dock!.time) + ' 同时入环' : '同一次交会点火在 ' + formatTime(burn?.time ?? 0) + ' 被浪费'}</span>
      </div>
      <dl className="burn-compare">
        <div><dt>返航点火</dt><dd>{formatTime(returnBurn?.time ?? 0)}</dd></div>
        <div><dt>交会点火</dt><dd>{formatTime(burn?.time ?? 0)}</dd></div>
        <div><dt>收绳</dt><dd>{reel ? formatTime(reel.time) : '不收绳'}</dd></div>
      </dl>
      <p className="compare-note">
        {compare === 'counterfactual'
          ? '对比：同样两次点火，这次收绳提前了 ' + Math.abs((reel?.time ?? 0) - (otherReel?.time ?? 0)).toFixed(1) + ' s，卫星被拉成高速掠过港环，船端单独入环不计成功。' + (other.result === 'salvaged' ? '合法运行在 ' + formatTime(otherBurn?.time ?? 0) + ' 的同一时刻点火，并于 ' + formatTime(other.events.find(event => event.kind === 'dock')?.time ?? 0) + ' 完成回收。' : '')
          : '本运行的两端在 ' + formatTime(dock?.time ?? 0) + ' 一同满足港环条件；切换到「收绳时机错误」可看到同样的两次点火如何因为收绳而落空。'}
      </p>
      <div className="replay-controls">
        <button title="跳至起航" aria-label="跳至起航" disabled={locked} onClick={() => onSeek(startTime(voyage))}><Rewind size={15} /></button>
        <button title={playing ? '暂停回放' : '播放回放'} aria-label={playing ? '暂停回放' : '播放回放'} disabled={locked} onClick={onPlay}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <span className="numeric">{formatTime(time)}</span>
        <button className="return-live" disabled={cursor === null} onClick={() => onSeek(null)}><Scale size={13} /> 回到结果</button>
      </div>
      <input disabled={locked} type="range" min={startTime(voyage)} max={endTime(voyage)} step="any" value={time}
        aria-label="回放进度" onChange={event => onSeek(event.currentTarget.valueAsNumber)} />
      <div className="replay-stats">
        <span>燃料 <strong>{round(sample.fuel)} u</strong></span>
        <span>拖缆 <strong>{sample.tether.attached ? round(sample.tether.length) + ' u' : '未连接'}</strong></span>
      </div>
      <fieldset disabled={locked}><FlightEvents events={voyage.events} time={time} onSeek={onSeek} /></fieldset>
    </div>
  </section>;
}
