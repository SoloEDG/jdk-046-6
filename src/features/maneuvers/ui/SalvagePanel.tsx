import { CircleDot, Link2, Radio } from 'lucide-react';
import type { FlightFrame } from '../../../shared/document';
import { RESULT_LABEL } from '../../../shared/document';
import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { berth, SATELLITE } from '../../orbits';
import { HOME, RING_RADIUS, RING_SPEED } from '../model/constants';

interface Props {
  frame: FlightFrame;
  mode: string;
  recovered: boolean;
}

function Readout({ label, value, ok, hint }: { label: string; value: string; ok: boolean; hint: string }) {
  return <div className={'berth-row ' + (ok ? 'ok' : '')}>
    <span className="berth-label">{label}</span>
    <span className="berth-value">{value}</span>
    <span className="berth-hint">{hint}</span>
  </div>;
}

export function SalvagePanel({ frame, mode, recovered }: Props) {
  const ship = berth(frame.ship, HOME, frame.time);
  const satellite = berth(frame.satellite, HOME, frame.time);
  const tether = frame.tether;
  const bothInside = ship.inside && satellite.inside;
  return <section className="panel">
    <div className="panel-head"><h2><Radio size={16} /> 回收目标</h2><span className="meta">{mode}</span></div>
    <div className="panel-body">
      <div className="sat-card">
        <div className="sat-name"><CircleDot size={14} /> {SATELLITE.name}</div>
        <p className="sat-note">失效漂移中，质量 {SATELLITE.mass} t。两端必须在同一时刻满足曙光港环条件才计回收。</p>
        <div className="sat-ids"><span>{SATELLITE.code}</span><span>轨道 r={SATELLITE.radius}</span></div>
      </div>

      <div className="berth-block">
        <div className="berth-head"><span>港环条件</span><span>距 ≤ {RING_RADIUS} · 速 ≤ {RING_SPEED}</span></div>
        <Readout label="拖船" ok={ship.inside} value={`${round(ship.distance)} u / ${round(ship.speed, 2)} u/s`}
          hint={ship.inside ? '已入环' : '未满足'} />
        <Readout label="卫星" ok={satellite.inside} value={`${round(satellite.distance)} u / ${round(satellite.speed, 2)} u/s`}
          hint={satellite.inside ? '已入环' : '环外或过快'} />
      </div>

      <div className={'tether-block ' + (tether.attached ? (tether.reeling ? 'reeling' : tether.taut ? 'taut' : 'slack') : '')}>
        <span><Link2 size={14} /> 软绳</span>
        <strong>{tether.attached ? (tether.reeling ? '收绳中' : tether.taut ? '绷紧 · 相互拉近' : '松弛 · 各自漂移') : '未连接'}</strong>
        <em>{tether.attached ? '缆长 ' + round(tether.length) + ' u' : '靠近卫星后可射出'}</em>
      </div>

      <div className={'verdict ' + (recovered || bothInside ? 'good' : 'bad')}>
        {recovered
          ? '云雀-7 已拖回曙光港 · 回收完成'
          : bothInside
          ? '双端同时满足 · ' + RESULT_LABEL.salvaged
          : ship.inside
            ? '仅船端满足 · 不计回收'
            : satellite.inside
              ? '仅卫星在环内 · 不计回收'
              : '两端均未满足港环条件'}
      </div>
      <p className="sat-time">当前时刻 {formatTime(frame.time)}{recovered ? ' · 等待下一颗失效卫星（重开刷新场景）' : ''}</p>
    </div>
  </section>;
}
