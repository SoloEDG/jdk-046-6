import { useEffect, useRef } from 'react';
import type { BodyState, FlightFrame, PortId } from '../../../shared/document';
import { length } from '../../../shared/geometry';
import { CHART_HEIGHT, CHART_WIDTH, stars } from '../lib/field';
import { portState } from '../lib/ephemeris';
import { PORTS } from '../model/ports';
import { SATELLITE, satelliteState } from '../model/satellite';

interface Props {
  time: number;
  /** The derelict is gone once recovered. */
  satellitePresent: boolean;
  target: PortId | null;
  frame: FlightFrame | null;
  trail: readonly FlightFrame[];
  /** Full run used to lock the view; keeps scrubbing from zooming the chart. */
  bounds: readonly FlightFrame[];
  forecast: boolean;
  /** Port the tug launches from. */
  origin: PortId;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

const PADDING = 26;
const MIN_SPAN = 170;

/** Fit the view to the whole run so the return leg never leaves the chart. */
function fitView(trail: readonly FlightFrame[], time: number): View {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  };
  const bodies: BodyState[] = [];
  for (const point of trail) {
    bodies.push(point.ship, point.satellite);
  }
  for (const point of bodies) include(point.position.x, point.position.y);
  // Only the home berth has to stay in frame; other ports may fall outside.
  const home = portState('dawn', time);
  include(home.position.x, home.position.y);
  include(home.position.x + 8, home.position.y + 8);
  include(home.position.x - 8, home.position.y - 8);
  if (!Number.isFinite(minX)) { minX = -MIN_SPAN; maxX = MIN_SPAN; minY = -MIN_SPAN; maxY = MIN_SPAN; }
  const spanX = Math.max(MIN_SPAN, maxX - minX + PADDING * 2);
  const spanY = Math.max(MIN_SPAN, maxY - minY + PADDING * 2);
  const scale = Math.min((CHART_WIDTH - 20) / spanX, (CHART_HEIGHT - 20) / spanY, 4.2);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, scale };
}

export function OrbitCanvas({ time, target, frame, trail, bounds, forecast, origin, satellitePresent }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = '#0b1317';
    ctx.fillRect(0, 0, CHART_WIDTH, CHART_HEIGHT);
    for (const star of stars) {
      ctx.fillStyle = 'rgba(183,210,220,' + star.alpha + ')';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }

    const view = fitView(bounds, time);
    const px = (x: number) => CHART_WIDTH / 2 + (x - view.x) * view.scale;
    const py = (y: number) => CHART_HEIGHT / 2 + (y - view.y) * view.scale;
    const sun = { x: px(0), y: py(0) };

    // Orbit rings.
    ctx.strokeStyle = '#203039';
    ctx.setLineDash([3, 6]);
    for (const item of PORTS) {
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, item.radius * view.scale, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(201,166,224,.35)';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, SATELLITE.radius * view.scale, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sun.
    ctx.fillStyle = '#e8be78';
    ctx.shadowColor = '#e8be78';
    ctx.shadowBlur = 23;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Actual / preview trails, one polyline per body.
    const drawTrail = (pick: (point: FlightFrame) => BodyState, color: string) => {
      if (trail.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.setLineDash(forecast ? [5, 6] : []);
      ctx.beginPath();
      for (const [index, point] of trail.entries()) {
        const body = pick(point);
        const x = px(body.position.x);
        const y = py(body.position.y);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
    };
    drawTrail(point => point.ship, forecast ? '#94e0b8' : '#6dbad6');
    drawTrail(point => point.satellite, forecast ? '#c9a6e0' : '#b58cd0');

    // Ports and berth rings.
    for (const item of PORTS) {
      const { position } = portState(item.id, time);
      const x = px(position.x);
      const y = py(position.y);
      ctx.fillStyle = item.color;
      ctx.strokeStyle = item.color;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
      ctx.fill();
      if (target === item.id) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(10, (item.captureRadius + 5) * view.scale), 0, 2 * Math.PI);
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.font = '600 12px system-ui';
      ctx.fillText(item.name, x + 12, y - 10);
    }

    // The derelict, and the tether once the line locks on.
    const satellite = satellitePresent ? frame?.satellite ?? satelliteState(time) : null;
    const sx = satellite ? px(satellite.position.x) : 0;
    const sy = satellite ? py(satellite.position.y) : 0;
    if (satellite) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(satellite.velocity.y, satellite.velocity.x));
    ctx.strokeStyle = SATELLITE.color;
    ctx.fillStyle = 'rgba(201,166,224,.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(-7, -4, 14, 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11, 0); ctx.lineTo(-7, 0);
    ctx.moveTo(7, 0); ctx.lineTo(11, 0);
    ctx.stroke();
    ctx.restore();
    ctx.font = '600 11px system-ui';
    ctx.fillStyle = SATELLITE.color;
    ctx.fillText('云雀-7', sx + 11, sy + 14);
    }

    // Tether between the two bodies, coloured by state.
    if (frame?.tether.attached) {
      const tx = px(frame.ship.position.x);
      const ty = py(frame.ship.position.y);
      const tether = frame.tether;
      const slack = !tether.taut;
      ctx.strokeStyle = tether.reeling ? '#f0a48c' : slack ? 'rgba(201,166,224,.55)' : '#e9d8a6';
      ctx.lineWidth = tether.reeling ? 2 : 1.2;
      ctx.setLineDash(slack ? [4, 4] : []);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      const bend = slack ? .18 : .04;
      ctx.quadraticCurveTo((tx + sx) / 2, (ty + sy) / 2 + Math.max(6, Math.min(18, length({ x: sx - tx, y: sy - ty }) * bend)), sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
      if (tether.reeling) {
        ctx.fillStyle = '#f0a48c';
        ctx.font = '600 10px system-ui';
        ctx.fillText('收绳中', (tx + sx) / 2 + 6, (ty + sy) / 2 - 8);
      }
    }

    // Tug.
    const ship = frame?.ship ?? portState(origin, time);
    const tx = px(ship.position.x);
    const ty = py(ship.position.y);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(Math.atan2(ship.velocity.y, ship.velocity.x));
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [time, target, frame, trail, bounds, forecast, origin, satellitePresent]);
  return <canvas ref={canvas} width={CHART_WIDTH * 2} height={CHART_HEIGHT * 2} role="img" aria-label="星系航图：拖船、失效卫星、软绳与计划航迹" />;
}
