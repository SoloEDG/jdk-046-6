import { Rocket, SlidersHorizontal, WandSparkles } from 'lucide-react';
import type { TowPlan, VoyageResult } from '../../../shared/document';
import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { RESULT_LABEL } from '../../../shared/document';
import { MIN_ROPE } from '../model/constants';
import { RangeField } from './RangeField';

interface Props {
  plan: TowPlan;
  preview: {
    fuelCost: number;
    feasible: boolean;
    trace: {
      voyage: { result: VoyageResult; reason: string; dockAt: number | null };
      milestones: { attach: number | null; reel: number | null; return: number | null; brake: number | null };
    };
  };
  fuel: number;
  locked: boolean;
  recovered: boolean;
  onPlan: (plan: TowPlan) => void;
  onSuggest: () => void;
  onLaunch: () => void;
}

export function PlanPanel({ plan, preview, fuel, locked, recovered, onPlan, onSuggest, onLaunch }: Props) {
  const { voyage, milestones } = preview.trace;
  const dock = voyage.dockAt;
  const reelDone = milestones.reel !== null;
  return <section className="panel plan-panel">
    <div className="panel-head"><h2><SlidersHorizontal size={16} /> 拖曳作业规划</h2>
      <button disabled={locked || recovered} onClick={onSuggest}><WandSparkles size={14} /> 推荐方案</button>
    </div>
    <div className="panel-body">
      <fieldset disabled={locked || recovered}>
        <div className="range-grid">
          <RangeField label="等待发射" value={plan.wait} min={0} max={40} step={2} onChange={wait => onPlan({ ...plan, wait })} />
          <RangeField label="拦截时长" value={plan.coast} min={16} max={36} step={2} onChange={coast => onPlan({ ...plan, coast })} />
          <RangeField label="放绳长度" value={plan.rope} min={10} max={40} step={2} onChange={rope => onPlan({ ...plan, rope })} />
          <RangeField label="松绳时长" value={plan.reelAt} min={0} max={48} step={2} onChange={reelAt => onPlan({ ...plan, reelAt })} />
          <RangeField label="收绳耗时" value={plan.reelDur} min={2} max={20} step={1} onChange={reelDur => onPlan({ ...plan, reelDur })} />
          <RangeField label="收绳后返航" value={plan.returnAt} min={12} max={56} step={2} onChange={returnAt => onPlan({ ...plan, returnAt })} />
          <RangeField label="返航时长" value={plan.returnDur} min={24} max={56} step={2} onChange={returnDur => onPlan({ ...plan, returnDur })} />
        </div>
        <label className="check"><input type="checkbox" checked={plan.guidedBrake}
          onChange={event => onPlan({ ...plan, guidedBrake: event.currentTarget.checked })} /> 入环制动（匹配港口速度）</label>
      </fieldset>

      <div className="tow-readout">
        <div><span>锁绳</span><strong>{milestones.attach ? formatTime(milestones.attach) : '—'}</strong></div>
        <div><span>收绳</span><strong>{milestones.reel ? formatTime(milestones.reel) : '不收绳'}</strong></div>
        <div><span>卫星末端</span><strong>{reelDone ? '已收至 ' + MIN_ROPE + ' u' : '自由漂移'}</strong></div>
      </div>

      <div className="launch">
        <div aria-live="polite" className="launch-metric">
          <strong className={preview.feasible ? '' : 'muted'}>{round(preview.fuelCost)} u</strong>
          <span>{preview.feasible
            ? '按牵引后轨迹预计耗油 · ' + formatTime(dock ?? 0) + ' 双端入环'
            : RESULT_LABEL[voyage.result] + ' · ' + voyage.reason}</span>
        </div>
        <button className="primary" disabled={locked || recovered || !preview.feasible} onClick={onLaunch}><Rocket size={17} /> 执行拖曳</button>
      </div>
      <p className={`tow-hint ${preview.feasible ? 'ok' : 'bad'}`}>
        {recovered
          ? '云雀-7 已经回收完毕。可以查看回放，或点右上角重开，等待下一颗失效卫星。'
          : preview.feasible
          ? '预览按牵引后的实际轨迹计算：船与卫星在同一时刻满足港环条件才会计入成功。'
          : voyage.result === 'outOfFuel' || preview.fuelCost > fuel
            ? '本方案油量不足；先在港内补给（会消耗星系时钟）。'
            : '当前方案不能把卫星带回：船端入环但卫星仍在环外、或卫星以过快速度扫过港环都不算回收。'}
      </p>
    </div>
  </section>;
}
