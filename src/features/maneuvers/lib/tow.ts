import type { BodyState, FlightEvent, FlightFrame, TowPlan, Voyage, VoyageResult } from '../../../shared/document';
import { add, length, scale, sub } from '../../../shared/geometry';
import { portState } from '../../orbits';
import { satelliteState } from '../../orbits/model/satellite';
import { encounter, recovered } from './capture';
import {
  FUEL_PER_DV, HOME, MIN_ROPE, PAYOUT_RATE, RING_RADIUS, RING_SPEED,
  SHIP_MASS, SATELLITE_MASS, STEP, SUBSTEPS, TETHER_DAMPING, TETHER_REACH,
} from '../model/constants';
import { describeTether, lineLimit, lineSchedule, reelRate } from './tether';

const TAIL = 70;

export interface SimInput {
  id: number;
  source: 'reference' | 'log';
  plan: TowPlan;
  /** Absolute galaxy time when the tug undocks. */
  startedAt: number;
  fuel: number;
}

export interface BurnCopy {
  time: number;
  label: string;
  dv: number;
  cost: number;
}

export interface TowTrace {
  voyage: Voyage;
  /** Total fuel the planned burns charge, independent of whether they were affordable. */
  plannedCost: number;
  /** When each rendezvous criterion was first reached, for the checklist UI. */
  milestones: {
    launch: number | null;
    attach: number | null;
    reel: number | null;
    return: number | null;
    brake: number | null;
  };
}

const fuelFor = (dv: { x: number; y: number }) => length(dv) * SHIP_MASS * FUEL_PER_DV;

export function simulateTow({ id, source, plan, startedAt, fuel: initialFuel }: SimInput): TowTrace {
  const events: FlightEvent[] = [];
  const frames: FlightFrame[] = [];
  const burns: BurnCopy[] = [];
  const milestones: TowTrace['milestones'] = { launch: null, attach: null, reel: null, return: null, brake: null };

  const launchAt = plan.wait;
  const meetAt = launchAt + plan.coast;
  const returnAt = meetAt + plan.returnAt;
  const arriveAt = returnAt + plan.returnDur;
  const limit = arriveAt + TAIL;

  const portStart = portState(HOME, startedAt);
  let ship: BodyState = { position: portStart.position, velocity: portStart.velocity };
  let satellite: BodyState = satelliteState(startedAt);

  let fuel = initialFuel;
  let attached = false;
  let attachTime = 0;
  let schedule = { from: 0, payoutEnd: 0, reelStart: Infinity, reelEnd: Infinity };
  let tetherLength = plan.rope;
  let taut = false;
  let reeling = false;

  let launched = false;
  let returned = false;
  let braked = false;
  let result: VoyageResult = 'missed';
  let reason = '超出作业时限';
  let dockAt: number | null = null;
  let shipAloneAt: { time: number; distance: number; speed: number } | null = null;
  let sweepAt: { time: number; speed: number } | null = null;
  let closest = { distance: Infinity, speed: Infinity };
  let plannedCost = 0;

  const emit = (time: number, kind: FlightEvent['kind'], label: string, detail: string, tag?: FlightEvent['tag']) =>
    events.push({ time: startedAt + time, kind, label, detail, tag });
  const say = (time: number, kind: FlightEvent['kind'], label: string, detail: string, tag?: FlightEvent['tag']) => {
    emit(time, kind, label, detail, tag);
    return true;
  };

  const snapshot = (time: number): FlightFrame => ({
    time: startedAt + time,
    ship: { position: ship.position, velocity: ship.velocity },
    satellite: { position: satellite.position, velocity: satellite.velocity },
    fuel,
    tether: describeTether(attached, tetherLength, taut, reeling),
  });

  const engine = (time: number, dv: { x: number; y: number }, label: string): boolean => {
    const cost = fuelFor(dv);
    plannedCost += cost;
    if (cost > fuel + 1e-7) {
      result = 'outOfFuel';
      reason = '返航点火所需燃料不足';
      say(time, 'miss', '点火失败 · 燃料不足', '需要 ' + cost.toFixed(1) + ' u，仅剩 ' + fuel.toFixed(1) + ' u');
      return false;
    }
    fuel -= cost;
    ship = { ...ship, velocity: add(ship.velocity, dv) };
    if (attached) {
      const gap = sub(satellite.position, ship.position);
      const distance = length(gap);
      if (distance > tetherLength - 1e-6) {
        const direction = scale(gap, 1 / distance);
        const closing = (satellite.velocity.x - ship.velocity.x) * direction.x + (satellite.velocity.y - ship.velocity.y) * direction.y;
        if (closing > 0) {
          const mass = SHIP_MASS + SATELLITE_MASS;
          const impulse = closing * (SHIP_MASS * SATELLITE_MASS) / mass;
          ship = { ...ship, velocity: add(ship.velocity, scale(direction, impulse / SHIP_MASS)) };
          satellite = { ...satellite, velocity: add(satellite.velocity, scale(direction, -impulse / SATELLITE_MASS)) };
        }
      }
    }
    burns.push({ time: startedAt + time, label, dv: length(dv), cost });
    emit(time, 'burn', label, 'Δv ' + length(dv).toFixed(2) + ' · 耗油 ' + cost.toFixed(1));
    return true;
  };

  // Always open with the parked state so previews start from the berth.
  frames.push(snapshot(0));
  let time = 0;
  for (; time <= limit + 1e-9; time += STEP) {
    // Parked at the port until the transfer burn: ride the port exactly.
    if (time < launchAt - 1e-9) {
      const parked = portState(HOME, startedAt + time);
      ship = parked;
      satellite = satelliteState(startedAt + time);
      if (time > 1e-9) frames.push(snapshot(time));
      continue;
    }

    if (!launched) {
      launched = true;
      const intercept = sub(scale(sub(satelliteState(startedAt + meetAt).position, ship.position), 1 / plan.coast), ship.velocity);
      if (!engine(time, intercept, '出航点火 · 拦截卫星')) break;
      milestones.launch = startedAt + time;
    }

    if (!attached && time >= meetAt - 1e-9) {
      const distance = length(sub(satellite.position, ship.position));
      if (distance <= TETHER_REACH) {
        attached = true;
        attachTime = time;
        tetherLength = Math.min(plan.rope, distance);
        schedule = lineSchedule(plan, attachTime, distance, PAYOUT_RATE);
        milestones.attach = startedAt + time;
        emit(time, 'attach', '射出软绳 · 锁住卫星', '间距 ' + distance.toFixed(1) + ' · 缆长上限 ' + plan.rope + '，先松绳让其自由漂移');
      } else if (time > meetAt + 6) {
        result = 'missed';
        reason = '软绳未触及卫星';
        say(time, 'miss', '软绳未触及卫星', '卫星在 ' + distance.toFixed(0) + ' 外');
        break;
      }
    }

    reeling = false;
    if (attached) {
      const limitState = lineLimit(schedule, plan, attachTime, time, PAYOUT_RATE);
      tetherLength = limitState.length;
      reeling = limitState.reeling;
      if (reeling && milestones.reel === null && time >= schedule.reelStart - 1e-9) {
        milestones.reel = startedAt + time;
        emit(time, 'reel', '收绳 · 拉回卫星', '收至 ' + MIN_ROPE + '，两端按质量分配冲量');
      }
    }

    if (!returned && time >= returnAt - 1e-9) {
      const home = portState(HOME, startedAt + arriveAt).position;
      let dv: { x: number; y: number };
      if (attached && taut) {
        const mass = SHIP_MASS + SATELLITE_MASS;
        const comPosition = scale(add(scale(ship.position, SHIP_MASS), scale(satellite.position, SATELLITE_MASS)), 1 / mass);
        const comVelocity = scale(add(scale(ship.velocity, SHIP_MASS), scale(satellite.velocity, SATELLITE_MASS)), 1 / mass);
        const need = sub(scale(sub(home, comPosition), 1 / plan.returnDur), comVelocity);
        dv = scale(need, mass / SHIP_MASS);
      } else {
        dv = sub(scale(sub(home, ship.position), 1 / plan.returnDur), ship.velocity);
      }
      if (!engine(time, dv, '返航点火 · 瞄准曙光港')) break;
      milestones.return = startedAt + time;
      returned = true;
    }

    if (plan.guidedBrake && time >= arriveAt - 1e-9 && !braked) {
      const portVelocity = portState(HOME, startedAt + arriveAt).velocity;
      let dv: { x: number; y: number };
      if (attached && taut) {
        const mass = SHIP_MASS + SATELLITE_MASS;
        const comVelocity = scale(add(scale(ship.velocity, SHIP_MASS), scale(satellite.velocity, SATELLITE_MASS)), 1 / mass);
        dv = scale(sub(portVelocity, comVelocity), mass / SHIP_MASS);
      } else {
        dv = sub(portVelocity, ship.velocity);
      }
      if (!engine(time, dv, '交会制动 · 匹配港速')) break;
      braked = true;
      milestones.brake = startedAt + time;
    }

    // Tether and motion: four substeps per displayed frame so the rope is stable.
    taut = false;
    for (let step = 0; step < SUBSTEPS; step += 1) {
      if (attached) {
        let gap = sub(satellite.position, ship.position);
        let distance = length(gap);
        if (distance > tetherLength - 1e-6) {
          const direction = scale(gap, 1 / distance);
          const rate = reeling ? reelRate(plan) : 0;
          const floor = -Math.max(0, distance - tetherLength) / STEP - rate;
          const radial = (satellite.velocity.x - ship.velocity.x) * direction.x + (satellite.velocity.y - ship.velocity.y) * direction.y;
          if (radial > floor) {
            const mass = SHIP_MASS + SATELLITE_MASS;
            const impulse = (radial - floor) * (SHIP_MASS * SATELLITE_MASS) / mass;
            const relative = sub(satellite.velocity, ship.velocity);
            const residual = relative.x * direction.x + relative.y * direction.y;
            const absorb = scale(direction, residual * TETHER_DAMPING);
            ship = { ...ship, velocity: add(add(ship.velocity, scale(direction, impulse / SHIP_MASS)), absorb) };
            satellite = { ...satellite, velocity: sub(add(satellite.velocity, scale(direction, -impulse / SATELLITE_MASS)), absorb) };
            taut = true;
            gap = sub(satellite.position, ship.position);
            distance = length(gap);
            if (distance > tetherLength + 1e-9) {
              const excess = distance - tetherLength;
              const unit = scale(gap, 1 / distance);
              ship = { ...ship, position: add(ship.position, scale(unit, excess * SATELLITE_MASS / mass)) };
              satellite = { ...satellite, position: add(satellite.position, scale(unit, -excess * SHIP_MASS / mass)) };
            }
          }
        }
      }
      ship = { ...ship, position: add(ship.position, scale(ship.velocity, STEP / SUBSTEPS)) };
      satellite = { ...satellite, position: add(satellite.position, scale(satellite.velocity, STEP / SUBSTEPS)) };
    }

    const frame = snapshot(time);
    frames.push(frame);

    const shipBerth = encounter(frame.ship, HOME, frame.time);
    const satelliteBerth = encounter(frame.satellite, HOME, frame.time);
    if (satelliteBerth.distance < closest.distance) closest = { distance: satelliteBerth.distance, speed: satelliteBerth.speed };

    const shipInside = shipBerth.distance <= RING_RADIUS && shipBerth.speed <= RING_SPEED;
    const satelliteInside = satelliteBerth.distance <= RING_RADIUS && satelliteBerth.speed <= RING_SPEED;

    if (shipInside && !satelliteInside && shipAloneAt === null) {
      shipAloneAt = { time, distance: satelliteBerth.distance, speed: satelliteBerth.speed };
    }
    if (!satelliteInside && satelliteBerth.distance <= RING_RADIUS && sweepAt === null) {
      sweepAt = { time, speed: satelliteBerth.speed };
    }
    if (recovered(frame, HOME)) {
      result = 'salvaged';
      reason = '双端捕获';
      dockAt = frame.time;
      emit(time, 'dock', '回收成功 · 双端入环', '船 ' + shipBerth.distance.toFixed(1) + ' / 卫星 ' + satelliteBerth.distance.toFixed(1));
      break;
    }
    if (time >= limit - 1e-9) {
      result = 'missed';
      reason = '超出作业时限';
      say(time, 'miss', '任务超时', '船距 ' + shipBerth.distance.toFixed(0) + ' · 卫星距 ' + satelliteBerth.distance.toFixed(0));
      break;
    }
  }

  // Warnings describe why a run failed; a successful recovery needs none.
  if (result !== 'salvaged') {
    const warnings: FlightEvent[] = [];
    if (sweepAt) {
      warnings.push({
        time: startedAt + sweepAt.time, kind: 'warn', tag: 'sweep',
        label: '卫星高速扫过港环',
        detail: '相对速度 ' + sweepAt.speed.toFixed(2) + ' 超过上限 ' + RING_SPEED + '，不计回收',
      });
    }
    if (shipAloneAt) {
      warnings.push({
        time: startedAt + shipAloneAt.time, kind: 'warn', tag: 'shipFirst',
        label: '船端先入环 · 卫星仍在环外',
        detail: '卫星距港 ' + shipAloneAt.distance.toFixed(1) + ' · 相对速度 ' + shipAloneAt.speed.toFixed(2),
      });
    }
    if (warnings.length) {
      events.push(...warnings);
      events.sort((a, b) => a.time - b.time);
    }
  }

  const ended = frames.at(-1) ?? snapshot(0);
  const voyage: Voyage = {
    id, source, startedAt, initialFuel, plan,
    frames, events, result, reason,
    reward: result === 'salvaged' ? 820 : 0,
    fuelUsed: Math.max(0, initialFuel - ended.fuel),
    dockAt,
    closest: { distance: closest.distance, speed: closest.speed },
  };
  return { voyage, plannedCost, milestones };
}
