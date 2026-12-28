import React, { useEffect, useState } from 'react';
import {
  Check,
  Timer,
  AlertCircle,
  Clock3,
  FileText,
  FileCheck2,
  Presentation,
  ChevronRight,
  ClipboardList,
} from 'lucide-react';
import { directory } from '../v2/directory.js';
import './flow.css';

function elapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function Turn({ event, stopped }) {
  const active = event?.type === 'start' && !stopped;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [active, event?.startedAtMs]);
  if (active)
    return (
      <span className="df-turn" role="timer" title="Time left this turn">
        <Timer />
        {elapsed(Math.max(0, event.deadlineMs - now + 999))}
      </span>
    );
  if (event?.type === 'complete')
    return (
      <span className="df-turn" title="Turn complete">
        <Check />
        {elapsed(event.durationMs)}
      </span>
    );
  if (event?.type === 'error')
    return (
      <span className="df-turn" title={event.error}>
        <AlertCircle />
        Stopped
      </span>
    );
  return (
    <span className="df-turn">
      <Clock3 />
      {stopped ? 'Paused' : 'Waiting'}
    </span>
  );
}

export function Flow({ agents, events, Face, openBoard }) {
  // Use only the most recent round. A previous review must never look like a new result.
  const last = events.at(-1);
  const turns = new Map();
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.phase !== last.phase || e.round !== last.round) break;
    if (!turns.has(e.employee)) turns.set(e.employee, e);
  }
  const stopped = [...turns.values()].some((e) => e.type === 'error');
  const donna = turns.get('donna');
  const delivered =
    donna?.type === 'complete' && donna.turn === donna.total && !stopped;
  const done = agents.filter((id) => turns.get(id)?.type === 'complete').length;
  function person(id) {
    const i = directory.findIndex(([, name]) => name.toLowerCase() === id);
    const [dept, name] = directory[i];
    const manager = id === 'donna';
    const e = turns.get(id);
    const state =
      stopped && e?.type === 'start' ? 'paused' : e?.type || 'waiting';
    return (
      <div
        key={id}
        className={'df-person' + (manager ? ' df-manager' : '')}
        data-state={state}
      >
        <button
          type="button"
          className="df-card"
          onClick={() => openBoard(id)}
          aria-label={'Open ' + name + '’s whiteboard'}
          title={'Open ' + name + '’s whiteboard'}
        >
          <Face i={manager ? 6 : i} size={manager ? 46 : 36} />
          <span className="df-person-name">
            <b>
              {name}
              <Presentation />
            </b>
            <span>{manager ? 'Operations manager' : dept}</span>
          </span>
          <Turn event={e} stopped={stopped} />
        </button>
      </div>
    );
  }
  const DeliveryIcon = delivered ? FileCheck2 : FileText;
  return (
    <div className="df-flow" role="group" aria-label="Team handoffs">
      <div className="df-layout">
        {agents.length ? (
          <div className="df-team">{agents.map(person)}</div>
        ) : (
          <div className="df-brief">
            <ClipboardList />
            <b>Your brief</b>
          </div>
        )}
        <div
          className="df-link"
          data-ready={agents.length ? done === agents.length : !!last}
        >
          <ChevronRight />
        </div>
        {person('donna')}
        <div className="df-link" data-ready={delivered}>
          <ChevronRight />
        </div>
        <div className="df-output" data-ready={delivered}>
          <DeliveryIcon />
          <span>
            <b>Delivery</b>
            <span>
              {delivered
                ? 'Ready'
                : stopped
                  ? 'Stopped'
                  : donna?.type === 'start'
                    ? 'Compiling'
                    : donna?.type === 'complete'
                      ? 'Drafted'
                      : 'Pending'}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
