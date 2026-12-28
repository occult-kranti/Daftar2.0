import React, { memo, useLayoutEffect, useRef } from 'react';
import { drawPerson } from '../art/index.js';
import { rooms } from './plan-geometry.js';
import { mountPlan } from './plan-camera.js';
import './plan.css';

const frames = new Map();
function person(i, mood = 'idle', dir = 'S', f = 0) {
  const key = [i, mood, dir, f].join();
  if (!frames.has(key)) {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 56;
    drawPerson(c.getContext('2d'), i, dir, mood, f);
    frames.set(key, c.toDataURL());
  }
  return frames.get(key);
}
const employee = { daisy: 0, arthur: 1, henry: 2, inez: 3, nora: 4, donna: 6 };
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
function Furniture({
  item: {
    x,
    y,
    type,
    size: [w, h],
  },
  flip,
}) {
  const box = <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} />;
  let detail;
  switch (type) {
    case 'desk':
      detail = (
        <>
          {box}
          <path d="M-53 19H53M-19 -16h38M0 -18v7M-7 -10H7" />
          <rect x="-25" y="-21" width="50" height="6" rx="2" />
          <rect x="-21" y="0" width="42" height="14" rx="2" />
          <path
            strokeWidth="2"
            strokeDasharray="2 2"
            d="M-17 4h35M-17 8h35M-8 11h16"
          />
          <rect x="29" width="7" height="12" rx="3" />
          <circle cx="45" cy="-11" r="6" />
          <path d="M50 -13q8 2 0 5" />
          <g transform="translate(-52 -11) rotate(-9)">
            <rect width="20" height="25" />
            <path d="M3 4h8M3 9h14M3 13h12M3 17h13" />
          </g>
        </>
      );
      break;
    case 'plant':
      detail = (
        <>
          <circle r="17" />
          <circle r="14" />
          {repeat(8, (i) => (
            <path
              key={i}
              transform={`rotate(${i * 45}) scale(${i % 2 ? 1 : 0.76})`}
              fill="#185879"
              d="M0 0Q-13 -14 0 -25Q10 -9 0 0L-2 -16Z"
            />
          ))}
          <circle r="3" />
        </>
      );
      break;
    case 'meeting':
      detail = (
        <>
          {[-1, 1].flatMap((sign) =>
            [-26, 0, 26].map((u) => (
              <g
                key={sign + '-' + u}
                transform={`translate(${u} ${sign * 38}) scale(1 ${sign})`}
              >
                <rect x="-10" y="-9" width="20" height="19" rx="6" />
                <path d="M-11 3v6q0 3 4 3h14q4 0 4 -3v-6" />
              </g>
            )),
          )}
          <rect x="-55" y="-31" width="110" height="62" rx="21" />
          <rect
            x="-51"
            y="-27"
            width="102"
            height="54"
            rx="18"
            fill="#256296"
          />
          <circle r="7" />
          <circle r="3" />
          <path d="M-40 -9h15v16h-15zM-37 -6h8m-8 4h10M20 7h19v10H20zM19 21h21" />
          <circle cx="32" cy="-11" r="4" />
        </>
      );
      break;
    case 'rack':
      detail = (
        <>
          {box}
          {repeat(6, (i) => (
            <g key={i} transform={`translate(-16 ${-34 + i * 11})`}>
              <rect width="32" height="9" rx="2" />
              <circle cx="5" cy="4" r="1.3" fill="#7ff5ff" className="bp-led" />
              <path strokeDasharray="2 2" d="M12 4h16" />
            </g>
          ))}
        </>
      );
      break;
    case 'book':
      detail = (
        <>
          {box}
          {repeat(14, (i) => (
            <rect
              key={i}
              x={-42 + i * 6}
              y={-10 + (i % 4)}
              width="5"
              height={21 - (i % 4)}
            />
          ))}
        </>
      );
      break;
    case 'sofa':
      detail = (
        <>
          <rect x="-22" y="-48" width="44" height="96" rx="8" />
          <rect x="7" y="-44" width="11" height="88" rx="4" />
          {[-39, 0].map((a) => (
            <rect key={a} x="-18" y={a} width="25" height="39" rx="5" />
          ))}
          <path d="M-14 -30l13 -4 4 13 -13 4Z" />
        </>
      );
      break;
    case 'tea':
      detail = (
        <>
          {box}
          <rect x="-31" y="-12" width="32" height="24" rx="6" />
          <circle cx="-17" r="3" />
          <path d="M-29 -12v11h7M7 -12h24v23H7zM10 -8h18M10 -5h18" />
          <circle cx="19" cy="3" r="5" />
        </>
      );
      break;
    case 'printer':
      detail = (
        <>
          {box}
          <rect x="-17" y="-17" width="34" height="18" rx="2" />
          <path d="M-19 7h38M-15 7v11h30V7M-10 11h16" />
          <circle cx="17" cy="4" r="1" />
        </>
      );
      break;
    case 'file':
      detail = (
        <>
          {box}
          {repeat(4, (i) => (
            <g key={i} transform={`translate(-15 ${-43 + i * 22})`}>
              <rect width="30" height="20" />
              <path d="M10 6h10" />
            </g>
          ))}
        </>
      );
      break;
    case 'easel':
      detail = (
        <>
          {box}
          <g transform="rotate(9)">
            <rect x="-23" y="-15" width="46" height="30" />
            <path d="M-18 12l12 -18L5 3l7 -5 8 14ZM-18 -5v-6h7" />
          </g>
          <path d="M-29 -14v25M-26 -9v22" />
        </>
      );
      break;
  }
  return (
    <g
      transform={`translate(${x} ${y}) scale(1 ${flip && type === 'desk' ? -1 : 1})`}
      className="bp-fixture"
    >
      {detail}
    </g>
  );
}
function Dimension({ x, y, length, label, angle = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} className="bp-dim">
      <path
        d={`M0 -9V20M${length} -9V20M-6 6l12 -12M${length - 6} 6l12 -12M0 0H${length / 2 - 36}M${length / 2 + 36} 0H${length}`}
        fill="none"
        stroke="currentColor"
      />
      <text textAnchor="middle" x={length / 2} y="5">
        {label}
      </text>
    </g>
  );
}
function Glass({ x, y, width, vertical }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${vertical ? 90 : 0})`}>
      <rect
        x="0"
        y="-6"
        width={width}
        height="12"
        fill="#103559"
        stroke="#71dfff"
        strokeWidth="1.4"
      />
      <path
        stroke="#6cddfa"
        strokeWidth="2"
        d={`M0 -2H${width}M0 2H${width}M${width / 2} -6v12`}
      />
    </g>
  );
}
function Room({ room: r }) {
  const { left, right, door, wall, upper, number, name, items } = r;
  return (
    <g>
      <g transform={`translate(${left + 22} ${upper ? 105 : 483})`}>
        <rect
          x="-7"
          y="-18"
          width="46"
          height="25"
          rx="3"
          fill="#204c78"
          stroke="#66bee6"
        />
        <text className="bp-num">{number}</text>
        <text x="55" className="bp-room">
          {name.toUpperCase()}
        </text>
      </g>
      {items.map((item, i) => (
        <Furniture key={i} item={item} flip={!upper} />
      ))}
      <path
        className="bp-wall"
        d={`M${left} ${wall}H${door - 38}M${door + 38} ${wall}H${right}`}
      />
      <g
        transform={`translate(${door - 38} ${wall}) scale(1 ${upper ? -1 : 1})`}
      >
        <path
          strokeDasharray="3 3"
          d="M0 0V76A76 76 0 0 0 76 0"
          fill="none"
          stroke="#79ceea"
        />
        <path d="M0 0V76" stroke="#c4edff" strokeWidth={3} />
      </g>
    </g>
  );
}
const Drawing = memo(function Drawing() {
  return (
    <g aria-hidden="true">
      <rect
        x="60"
        y="66"
        width="1080"
        height="648"
        fill="#154076"
        fillOpacity=".54"
      />
      <path d="M60 330H1140V450H60Z" fill="#082549" fillOpacity=".61" />
      <rect
        x="60"
        y="66"
        width="1080"
        height="648"
        stroke="#609ecd"
        strokeWidth="21"
        fill="none"
        opacity=".14"
      />
      <path
        d="M76 82H1124V314H76ZM76 466H1124V698H76Z"
        fill="none"
        stroke="#5f9ecf"
        strokeDasharray="2 5"
        opacity=".38"
      />
      {rooms.map(({ left, right, upper, id }) => (
        <g key={id}>
          <rect
            x={left + 6}
            y={upper ? 71 : 455}
            width={right - left - 12}
            height="10"
            fill="url(#bp-hatch)"
          />
          <rect
            x={left + 6}
            y={upper ? 315 : 699}
            width={right - left - 12}
            height="10"
            fill="url(#bp-hatch)"
          />
        </g>
      ))}
      {rooms.map((room) => (
        <Room key={room.id} room={room} />
      ))}
      <path
        className="bp-wall"
        d="M380 66V330M820 66V330M380 450V714M820 450V714"
      />
      <rect className="bp-wall" x="60" y="66" width="1080" height="648" />
      {[66, 714].map((y) => (
        <g key={y}>
          {[104, 251, 428, 647, 864, 1011].map((x) => (
            <Glass
              x={x}
              y={y}
              key={x}
              width={x === 428 || x === 647 ? 125 : 85}
            />
          ))}
        </g>
      ))}
      {[60, 1140].flatMap((x) =>
        [117, 244, 502, 618].map((y) => (
          <Glass x={x} y={y} key={x + '-' + y} width={64} vertical />
        )),
      )}
      {[66, 330, 450, 714].flatMap((y) =>
        [60, 380, 820, 1140].map((x) => (
          <rect
            key={x + '-' + y}
            x={x - 8}
            y={y - 8}
            width="16"
            height="16"
            fill="#c7f3ff"
            stroke="#479aca"
          />
        )),
      )}
      <Dimension x={60} y={31} length={320} label="8 000" />
      <Dimension x={380} y={31} length={440} label="11 000" />
      <Dimension x={820} y={31} length={320} label="8 000" />
      <Dimension x={60} y={751} length={1080} label="27 000" />
      <Dimension x={1175} y={66} length={648} label="16 200" angle={90} />
      {[66, 330, 450].map((y) => (
        <Dimension
          key={y}
          x={25}
          y={y === 66 ? 330 : y === 330 ? 450 : 714}
          length={y === 330 ? 120 : 264}
          angle={-90}
          label={y === 330 ? '3 000' : '6 600'}
        />
      ))}
      {[380, 820].map((x) => (
        <g key={x} transform={`translate(${x} 390)`}>
          <path
            d="M0 -60V60"
            stroke="#76cde8"
            strokeDasharray="4 4"
            opacity=".45"
          />
          <path
            d="M-10 -7l7 7 -7 7M0 -7l7 7 -7 7"
            fill="none"
            stroke="#76cde8"
            strokeWidth="2"
          />
        </g>
      ))}
      <path
        stroke="#84d9f2"
        strokeDasharray="8 7"
        strokeWidth="1.5"
        opacity=".55"
        d="M256 390H544M656 390H1050M65 341H1135M65 438H1135"
      />
      <g className="bp-hall">
        <text x="99" y="404" fontSize="43">
          01
        </text>
        <text x="164" y="389">
          FLOOR
        </text>
        <text x="164" y="406" fontSize="13">
          MAIN HALL
        </text>
      </g>
      <g transform="translate(1090 390)" stroke="#88cbe9" fill="none">
        <circle r="27" />
        <path d="M0 -32v60M-32 0h64M-10 12L0 -23l10 35L0 6Z" />
        <path d="M0 -23v29l-10 6Z" fill="#a4e5ff" />
      </g>
    </g>
  );
});
function Staff({ room: { x, y, id }, p, onSelect, selected }) {
  const pose =
    { blocked: 'blocked', done: 'review', working: 'working' }[p.state] ||
    'idle';
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${p.name}, ${p.role}, ${p.state}`}
      aria-pressed={selected}
      transform={`translate(${x} ${y})`}
      data-person={id}
      className={'bp-staff bp-' + p.state}
      onClick={(e) => {
        if (e.detail === 0) onSelect(id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(id);
        }
      }}
    >
      <title>
        {p.name} · {p.role} · {p.state}
      </title>
      <rect x="-40" y="-45" width="80" height="98" fill="transparent" />
      <circle className="bp-halo" r="33" />
      <g className="bp-bob">
        <image
          className="bp-sprite"
          href={person(employee[id], pose)}
          x="-32"
          y="-38"
          width="64"
          height="75"
        />
        {pose === 'working' && (
          <image
            className="bp-sprite bp-type"
            href={person(employee[id], pose, 'S', 1)}
            x="-32"
            y="-38"
            width="64"
            height="75"
          />
        )}
      </g>
      <g transform="translate(0 42)">
        <rect
          className="bp-name"
          x="-49"
          y="-13"
          width="98"
          height="26"
          rx="5"
        />
        <g transform="translate(-34 0)">
          {p.state === 'blocked' ? (
            <>
              <rect
                x="-8"
                y="-8"
                rx="2"
                width="16"
                height="16"
                fill="var(--signal)"
              />
              <path d="M0 -5v6M0 3v2" strokeWidth="3" stroke="#10213b" />
            </>
          ) : p.state === 'working' ? (
            <path
              className="bp-work"
              d="M-6 5V-1M-1 5V-6M4 5V-3"
              stroke="var(--signal)"
              strokeWidth="3"
            />
          ) : p.state === 'done' ? (
            <path
              d="M-7 0l5 5 9 -10"
              fill="none"
              stroke="var(--signal)"
              strokeWidth="3"
            />
          ) : (
            <circle
              r="5"
              strokeWidth="2.2"
              fill="none"
              stroke="var(--signal)"
            />
          )}
        </g>
        <text x="8" y="6" textAnchor="middle">
          {p.name}
        </text>
      </g>
    </g>
  );
}
export function Plan({
  people,
  selected,
  onSelect,
  onBlank,
  apiRef,
  onZoom,
  tool = 'select',
  children,
}) {
  const root = useRef(null);
  const current = useRef();
  current.current = { onSelect, onBlank, onZoom, tool };
  useLayoutEffect(
    () => mountPlan(root.current, current, apiRef, person),
    [apiRef],
  );
  return (
    <div
      ref={root}
      className="bp-root"
      data-tool={tool}
      tabIndex={0}
      aria-label="Office floor one. Walk using WASD, arrow keys or tap. Drag to pan and pinch or scroll to zoom."
    >
      <svg className="bp-paper" aria-hidden="true">
        <defs>
          <pattern
            id="bp-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 6L6 0" stroke="#75ccf7" opacity=".38" />
          </pattern>
          <pattern
            id="bp-grid"
            width="100"
            height="100"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 100V0H100"
              fill="none"
              stroke="#5fa1cf"
              strokeWidth="1.4"
              opacity=".35"
            />
            <path
              d="M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100"
              fill="none"
              stroke="#78bcf1"
              opacity=".11"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#bp-grid)" />
      </svg>
      <svg className="bp-world" width="1200" height="780">
        <Drawing />
        <polyline
          className="bp-path"
          fill="none"
          stroke="#ffda85"
          strokeWidth="3"
          strokeDasharray="5 5"
          pointerEvents="none"
        />
        {rooms.map((room) => {
          const p = people.find((a) => a.id === room.id);
          return (
            p && (
              <Staff
                key={room.id}
                room={room}
                p={p}
                selected={selected === room.id}
                onSelect={onSelect}
              />
            )
          );
        })}
        <g
          className="bp-player"
          pointerEvents="none"
          transform="translate(600 390)"
        >
          <circle r="30" fill="#ffc86633" stroke="#ffd584" strokeWidth="2" />
          <image
            className="bp-sprite"
            href={person(5)}
            x="-28"
            y="-35"
            width="56"
            height="65"
          />
          <text textAnchor="middle" y="47">
            YOU
          </text>
        </g>
        <g className="bp-notes">{children}</g>
      </svg>
    </div>
  );
}
