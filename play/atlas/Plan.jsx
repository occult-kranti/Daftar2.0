import React, { memo, useLayoutEffect, useRef } from 'react';
import { Portrait, PortraitDefs } from './Portrait.jsx';
import interior from './atelier.webp';
import { rooms } from './plan-geometry.js';
import { mountPlan } from './plan-camera.js';
import './plan.css';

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
const widths = [163, 151, 186, 133, 209, 121];
const Interior = memo(function Interior() {
  return (
    <g aria-hidden="true" className="bp-interior">
      <rect
        className="bp-plinth"
        x="60"
        y="70"
        rx="5"
        width="1080"
        height="648"
      />
      <image
        href={interior}
        x="60"
        y="66"
        width="1080"
        height="648"
        preserveAspectRatio="none"
      />
      {rooms.map(({ left, right, number, name, upper }, i) => (
        <g
          className="bp-room-title"
          key={number}
          transform={
            'translate(' + (left + right) / 2 + ' ' + (upper ? 99 : 483) + ')'
          }
        >
          <rect
            className="bp-department"
            x={-widths[i] / 2}
            y="-15"
            width={widths[i]}
            height="30"
            rx="7"
          />
          <text x={-widths[i] / 2 + 12} y="5" className="bp-code">
            {number}
          </text>
          <path
            d={'M' + (46 - widths[i] / 2) + ' -7v14'}
            stroke="white"
            opacity=".34"
            strokeWidth="1"
          />
          <text className="bp-dept-title" x={-widths[i] / 2 + 56} y="5.7">
            {name}
          </text>
        </g>
      ))}
      <g className="bp-hallmark" transform="translate(107 390)">
        <path
          d="M0 8V-8h16V8ZM0 0H16M8 -8V0"
          stroke="currentColor"
          strokeWidth="1.6"
          fill="none"
        />
        <text x="26" y="5">
          MAIN HALL
        </text>
      </g>
      <g
        className="bp-hallmark"
        transform="translate(1084 392)"
        textAnchor="middle"
      >
        <circle r="22" fill="none" stroke="currentColor" strokeWidth="1" />
        <path
          d="M-8 12L0 -15L8 12L0 6Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path d="M-8 12L0 -15V6Z" fill="currentColor" />
        <text y="-29">N</text>
      </g>
      <Dimension x={60} y={31} length={320} label="8.0 m" />
      <Dimension x={380} y={31} length={440} label="11.0 m" />
      <Dimension x={820} y={31} length={320} label="8.0 m" />
      <Dimension x={60} y={750} length={1080} label="27.0 m" />
      <Dimension x={1175} y={66} length={648} label="16.2 m" angle={90} />
      <Dimension x={25} y={714} length={648} label="16.2 m" angle={-90} />
    </g>
  );
});
function Staff({ room: { x, y, id }, p, onSelect, selected }) {
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={p.name + ', ' + p.role + ', ' + p.state}
      aria-pressed={selected}
      transform={'translate(' + x + ' ' + y + ')'}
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
      <rect x="-46" y="-36" width="92" height="98" fill="transparent" />
      <g className="bp-badge">
        <circle r="38" className="bp-ring" />
        <circle r="32.5" className="bp-halo" />
        <Portrait i={p.i} radius={30} />
        <g className="bp-signal" transform="translate(23 20)">
          <circle r="9" fill="var(--signal)" stroke="white" strokeWidth="2.6" />
          {p.state === 'blocked' && (
            <path d="M0 -5v6M0 3v2" stroke="white" strokeWidth="2.8" />
          )}
          {p.state === 'done' && (
            <path
              d="M-4 0l3 3 5 -6"
              fill="none"
              stroke="white"
              strokeWidth="2"
            />
          )}
          {p.state === 'working' && (
            <circle
              r="11"
              fill="none"
              stroke="var(--signal)"
              className="bp-working-pulse"
            />
          )}
        </g>
        <g transform="translate(0 46)">
          <rect
            className="bp-name"
            x="-39"
            y="-14"
            width="78"
            height="28"
            rx="14"
          />
          <text y="5.9" textAnchor="middle">
            {p.name}
          </text>
        </g>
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
  blueprint,
  children,
}) {
  const root = useRef(null),
    current = useRef();
  current.current = { onSelect, onBlank, onZoom, tool };
  useLayoutEffect(() => mountPlan(root.current, current, apiRef), [apiRef]);
  useLayoutEffect(() => {
    if (blueprint) apiRef.current?.syncGrid();
  }, [blueprint, apiRef]);
  return (
    <div
      ref={root}
      className={'bp-root' + (blueprint ? ' is-blueprint' : '')}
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
            id="bp-dot"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="10" cy="10" r="1.05" fill="#809893" opacity=".38" />
          </pattern>
          <pattern
            id="bp-grid"
            width="100"
            height="100"
            patternUnits="userSpaceOnUse"
          >
            {blueprint ? (
              <path
                d="M0 0H100V100M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100"
                fill="none"
                stroke="#729bb5"
                strokeWidth="1"
                opacity=".17"
              />
            ) : (
              <rect width="100" height="100" fill="url(#bp-dot)" />
            )}
          </pattern>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill={blueprint ? 'url(#bp-grid)' : 'url(#bp-dot)'}
        />
      </svg>
      <svg className="bp-world" width="1200" height="780">
        <PortraitDefs />
        {blueprint ? <Drawing /> : <Interior />}
        <polyline
          className="bp-path"
          vectorEffect="non-scaling-stroke"
          fill="none"
          strokeWidth="3"
          strokeDasharray="3 7"
          strokeLinecap="round"
          pointerEvents="none"
        />
        <circle
          className="bp-target"
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
          visibility="hidden"
        />
        {rooms.map((room) => {
          const p = people.find((a) => a.id === room.id);
          return (
            p && (
              <Staff
                key={room.id}
                {...{ room, p, onSelect }}
                selected={room.id === selected}
              />
            )
          );
        })}
        <g
          className="bp-player"
          pointerEvents="none"
          transform="translate(600 390)"
        >
          <circle className="bp-aura" r="35" />
          <g className="bp-direction">
            <path
              d="M0 -41L-8 -30H8Z"
              strokeLinejoin="round"
              stroke="#fff"
              strokeWidth="1.6"
              fill="#007361"
            />
          </g>
          <circle r="28.5" stroke="white" strokeWidth="2.4" fill="#007361" />
          <Portrait i={5} radius={25} />
          <g className="bp-you" transform="translate(0 36)">
            <rect x="-26" y="-11" width="52" height="23" rx="11.5" />
            <text textAnchor="middle" y="6">
              You
            </text>
          </g>
        </g>
        <g className="bp-notes">{children}</g>
      </svg>
      {[-1, 1].map((direction) => (
        <button
          key={direction}
          type="button"
          className={'bp-wing ' + (direction < 0 ? 'west' : 'east')}
          aria-label={
            direction < 0 ? 'Rooms to the left' : 'Rooms to the right'
          }
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => apiRef.current?.wing(direction)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path
              d={direction < 0 ? 'M13 4L7 10L13 16' : 'M7 4L13 10L7 16'}
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}
