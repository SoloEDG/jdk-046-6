import type { BodyState } from '../../../shared/document';
import { vec } from '../../../shared/geometry';

/**
 * The derelict satellite drifts on a slow, slightly higher orbit than Dawn.
 * It is not under power, so its state is a pure ballistic circle: no player
 * input can change it while the tether is slack.
 */
export const SATELLITE = {
  name: '失联气象卫星 · 云雀-7',
  code: 'LARK-7',
  mass: 9,
  radius: 96,
  period: 420,
  phase: 1.79,
  color: '#c9a6e0',
} as const;

export function satelliteState(time: number): BodyState {
  const angularSpeed = Math.PI * 2 / SATELLITE.period;
  const angle = SATELLITE.phase + time * angularSpeed;
  const x = Math.cos(angle) * SATELLITE.radius;
  const y = Math.sin(angle) * SATELLITE.radius;
  return { position: vec(x, y), velocity: vec(-angularSpeed * y, angularSpeed * x) };
}
