import type { FlightEvent } from '../../../shared/document';
import { formatTime } from '../../../shared/time';

const TONE: Record<string, string> = {
  launch: 'mint', attach: 'blue', reel: 'amber', burn: 'mint', warn: 'rose', dock: 'mint', miss: 'rose',
};

export function FlightEvents({ events, time, onSeek }: {
  events: readonly FlightEvent[]; time: number; onSeek: (time: number) => void;
}) {
  return <div className="event-list">
    {events.map((event, index) => <button className={'event ' + (TONE[event.kind] ?? '') + (Math.abs(time - event.time) < .05 ? ' selected' : '')}
      key={index} onClick={() => onSeek(event.time)} title={event.detail}>
      <span>{formatTime(event.time)}</span>
      <b>{event.label}</b>
      <small>{event.detail}</small>
    </button>)}
  </div>;
}
