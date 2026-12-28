import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  DraftingCompass,
  Armchair,
  Building2,
  Check,
  Timer,
  CircleAlert,
  BriefcaseBusiness,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cloud,
  Crosshair,
  FileInput,
  Fullscreen,
  Hand,
  HardDrive,
  Layers,
  Menu,
  Minus,
  MousePointer2,
  Network,
  PanelsTopLeft,
  Pin,
  Plus,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Plan } from './Plan.jsx';
import { Face } from './Portrait.jsx';
import { directory } from '../v2/directory.js';
import { Director, hasDirector } from '../director/Director.jsx';
import { directorRequest } from '../director/client.js';
import { amend, getNotes } from '../director/notes.js';
import { watchBoard } from '../studio/board.js';
import { Studio } from '../studio/Studio.jsx';
import { headers } from '../sync/client.js';
import { changeTheme } from '../themes.js';
import './atlas.css';
import './atlas-panels.css';

const staff = directory.map(([role, name], i) => ({
  name,
  id: name.toLowerCase(),
  i: i === 5 ? 6 : i,
  role,
}));
const api = hasDirector
  ? (op, params) => directorRequest(headers, op, params)
  : null;
const guest = !!document.querySelector('meta[name="daftar-guest"]');
const work = ['queued', 'running', 'waiting', 'delivering'];
const problem = ['blocked', 'review'];
const assignment = (j) =>
  typeof j.agents === 'string' ? JSON.parse(j.agents) : j.agents || [];
const pinPrefix = '[Atlas] ';
const floorPins = (b) =>
  b.items.filter((i) => i.kind === 'note' && i.text.startsWith(pinPrefix));
function inspect(p, jobs, device) {
  const related = jobs.filter(
    (j) => p.id === 'donna' || assignment(j).includes(p.id),
  );
  const attention = related.find((j) => problem.includes(j.state));
  const active = related.find((j) => work.includes(j.state));
  const last = related.find((j) => j.state === 'done');
  const state = attention
    ? 'blocked'
    : active || device?.active.includes(p.id)
      ? 'working'
      : last
        ? 'done'
        : 'idle';
  return { ...p, state, job: attention || active || last };
}
function IconButton({ title, icon: Icon, children, ...props }) {
  return (
    <button aria-label={title} title={title} {...props}>
      <Icon />
      {children}
    </button>
  );
}
function Mark() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className="at-mark">
      <path
        d="M5 4H21L35 13V27L21 36H5Z"
        stroke="currentColor"
        strokeWidth={3.4}
      />
      <path
        d="M5 4L19 13V27L5 36M19 13L35 13M19 27L35 27"
        stroke="currentColor"
        strokeWidth={2.2}
      />
    </svg>
  );
}
const layerKey = 'daftar.atlas.layer';
const statusWords = {
  idle: 'Available',
  blocked: 'Needs attention',
  done: 'Delivered',
  working: 'In progress',
};
function Atlas() {
  const [blueprint, changeLayer] = useState(() => {
    try {
      return localStorage.getItem(layerKey) === 'blueprint';
    } catch {
      return false;
    }
  });
  function switchLayer(next) {
    changeLayer(next);
    try {
      localStorage.setItem(layerKey, next ? 'blueprint' : 'interior');
    } catch {}
  }
  const [workspace, update] = useState(null),
    [request, desk] = useState(() =>
      hasDirector && /^#run=[0-9a-f-]{36}$/.test(location.hash)
        ? { tab: 'Runs', linkedRun: location.hash.slice(5) }
        : null,
    );
  const [studio, panel] = useState(null),
    [device, live] = useState(null);
  const camera = useRef(),
    zoomLabel = useRef();
  function scale(z) {
    const el = zoomLabel.current;
    if (el) el.textContent = Math.round(z * 100) + '%';
    document
      .querySelector('.bp-notes')
      ?.style.setProperty(
        '--pin-scale',
        String(Math.min(3, Math.max(0.6, 1 / z))),
      );
  }
  const [tool, choose] = useState('select'),
    [selected, select] = useState(null),
    [menu, toggle] = useState(false);
  const [pins, setPins] = useState([]),
    [editing, edit] = useState(null),
    [problemText, warn] = useState(''),
    [saving, wait] = useState(false);
  const [mobile, narrow] = useState(matchMedia('(max-width:810px)').matches);
  const pid = workspace?.projectId,
    canUse = !hasDirector || !!pid,
    jobs = workspace?.runs || [];
  const people = staff.map((p) => inspect(p, jobs, device)),
    person = people.find((p) => p.id === selected);
  const isBusy = ['Running', 'Preparing'].includes(device?.status);
  const seen = useRef(0);
  const reload = useCallback(() => {
    if (hasDirector && !pid) return;
    const revision = ++seen.current;
    const read = api
      ? api('pins', { projectId: pid })
      : getNotes(null, pid).then(({ board }) => ({ pins: floorPins(board) }));
    read
      .then(({ pins }) => {
        if (revision === seen.current) {
          setPins(pins);
          warn('');
        }
      })
      .catch((e) => {
        if (revision === seen.current) warn(e.message);
      });
  }, [pid]);
  useEffect(() => {
    const q = matchMedia('(max-width:810px)'),
      onResize = () => narrow(q.matches);
    q.addEventListener('change', onResize);
    return () => q.removeEventListener('change', onResize);
  }, []);
  useEffect(() => {
    edit(null);
    setPins([]);
    select(null);
    warn('');
    return () => {
      seen.current++;
    };
  }, [pid]);
  useEffect(() => {
    if (!request && !studio) reload();
    if (!hasDirector) return watchBoard('donna', reload);
  }, [pid, !!request, !!studio, reload, workspace?.done]);
  function open(tab, args = {}) {
    toggle(false);
    choose('select');
    if (hasDirector) desk({ tab, ...args });
    else if (args.prefill && !isBusy)
      panel({ device: true, brief: args.prefill });
    else if (tab === 'Boards') panel({ board: args.board || 'donna' });
    else
      panel(
        isBusy && !args.board
          ? { tab: 'Run' }
          : args.board
            ? args
            : {
                tab: tab === 'Runs' ? 'History' : 'Brief',
                person: args.agent === 'donna' ? null : args.agent,
              },
      );
  }
  function board(id) {
    open('Boards', { board: id });
  }
  function clear() {
    select(null);
    edit(null);
    toggle(false);
    choose('select');
  }
  function focus(id) {
    clear();
    select(id);
    camera.current?.focus(id);
  }
  function beginPin({ x, y }, old) {
    if (!canUse || saving) return;
    clear();
    edit({
      x: Math.round(x),
      y: Math.round(y),
      old,
      text: old?.text.slice(pinPrefix.length) || '',
    });
  }
  async function save(remove = false) {
    if (saving || !editing) return;
    const { x, y, text, old } = editing;
    if (!remove && !text.trim()) return;
    wait(true);
    warn('');
    const rev = ++seen.current;
    try {
      const next = await amend(
        api,
        pid,
        remove ? [] : [{ x, y, text: pinPrefix + text.trim(), color: 0 }],
        old,
      );
      if (seen.current === rev) {
        setPins(floorPins(next));
        edit(null);
      }
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    function follow() {
      const match = location.hash.match(
        /^#run=([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/,
      );
      if (match && hasDirector) desk({ tab: 'Runs', linkedRun: match[1] });
    }
    function key(e) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return;
      if (e.key === 'Escape' && !saving) {
        clear();
        return;
      }
      if (
        e.target.closest('button,a,textarea,select,input,[contenteditable]') ||
        editing
      )
        return;
      const k = e.key.toLowerCase();
      if (k === 'f') camera.current.fit();
      if (k === 'v') choose('select');
      if (k === 'h') choose('pan');
      if (k === 'n' && canUse) choose('note');
      if (k === 't') open('Chat');
      if (k === 'r') open('Runs');
      if (k === 'c' && hasDirector) open('Projects');
    }
    window.addEventListener('hashchange', follow);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('hashchange', follow);
      window.removeEventListener('keydown', key);
    };
  });
  const tools = [
    ['select', MousePointer2, 'Walk and select · V'],
    ['pan', Hand, 'Pan · H'],
    ['note', Pin, 'Place a board pin · N'],
  ];
  const signUrl = '/signin-with-chatgpt?returnTo=%2F%3Ftheme%3Datlas';
  const hasAccount = workspace?.account;
  const links = [
    ['Assign', Network, 'Assign task'],
    ['Runs', ClipboardList, 'Runs'],
    ['Boards', PanelsTopLeft, 'Whiteboards'],
    ...(hasDirector
      ? [
          ['Import', FileInput, 'Import chats'],
          ['Projects', BriefcaseBusiness, 'Projects'],
        ]
      : []),
  ];
  return (
    <>
      <div className="at-app">
        <div className="at-top">
          <button
            className="at-mobile"
            aria-expanded={menu}
            aria-controls="office-rail"
            aria-label="Office menu"
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <div className="at-brand">
            <Mark />
            <b>Daftar</b>
            <span>Engineer Atlas</span>
          </div>
          <div className="at-project">
            {hasDirector ? (
              <button onClick={() => open('Projects')}>
                <Layers />
                <span>
                  {workspace?.label || 'Opening office'} <i>/</i>{' '}
                  <strong>{workspace?.title || 'Projects'}</strong>
                </span>
                <ChevronDown />
              </button>
            ) : (
              <>
                <HardDrive />
                <span>
                  Device studio <i>/</i> <strong>My office</strong>
                </span>
              </>
            )}
          </div>
          <button
            className="at-classic"
            title="Switch to Classic"
            aria-label="Switch to Classic"
            onClick={() => changeTheme('classic', isBusy)}
          >
            <Box />
            <span>Classic</span>
          </button>
          {hasAccount && (
            <IconButton
              icon={Settings2}
              title="Account and connections"
              onClick={() => open('Account')}
            />
          )}
          {guest && (
            <a className="at-sign" target="_top" href={signUrl}>
              Sign in
              <ArrowUpRight />
            </a>
          )}
          <button
            className="at-cta"
            aria-label={hasDirector ? 'Talk to Donna' : 'Donna'}
            onClick={() => open('Chat')}
          >
            <Face i={6} size={32} />
            <span>{hasDirector ? 'Talk to ' : ''}Donna</span>
            <ArrowRight />
          </button>
        </div>
        <div className="at-body">
          {mobile && menu && (
            <button
              className="at-shield"
              aria-label="Dismiss office menu"
              onClick={() => toggle(false)}
            />
          )}
          <div
            id="office-rail"
            inert={mobile && !menu}
            className={'at-rail' + (menu ? ' is-open' : '')}
          >
            <div className="at-label">Workspace</div>
            {links.map(([tab, Icon, text]) => (
              <button key={tab} onClick={() => open(tab)}>
                <Icon />
                {text}
                {tab === 'Runs' && workspace?.active > 0 && (
                  <em>{workspace.active}</em>
                )}
              </button>
            ))}
            <div className="at-label at-divide">
              Team<span>{people.length}</span>
            </div>
            {people.map((p) => (
              <button
                key={p.id}
                className="at-person"
                aria-pressed={p.id === selected}
                onClick={() => focus(p.id)}
              >
                <Face i={p.i} size={36} />
                <span>
                  {p.name}
                  <small>{p.role}</small>
                </span>
                <i
                  className={'at-signal ' + p.state}
                  title={statusWords[p.state]}
                  aria-label={statusWords[p.state]}
                >
                  {p.state === 'blocked' ? (
                    <CircleAlert />
                  ) : p.state === 'done' ? (
                    <Check />
                  ) : p.state === 'working' ? (
                    <Timer />
                  ) : null}
                </i>
              </button>
            ))}
            <div className="at-lower">
              {hasAccount && (
                <button onClick={() => open('Account')}>
                  <Settings2 />
                  Connections
                </button>
              )}
              {guest && (
                <a href={signUrl} target="_top">
                  <Cloud />
                  Sign in with ChatGPT
                </a>
              )}
              <button
                className="at-rail-classic"
                onClick={() => changeTheme('classic', isBusy)}
              >
                <Box />
                Classic theme
              </button>
            </div>
          </div>
          <div className="at-sheet">
            <div className="at-head">
              <span className="at-title">
                <Building2 /> Floor 01
              </span>
              <div className="at-layer" role="group" aria-label="Floor view">
                <IconButton
                  title="Interior"
                  icon={Armchair}
                  aria-pressed={!blueprint}
                  onClick={() => switchLayer(false)}
                >
                  <span>Interior</span>
                </IconButton>
                <IconButton
                  title="Blueprint"
                  icon={DraftingCompass}
                  aria-pressed={blueprint}
                  onClick={() => switchLayer(true)}
                >
                  <span>Blueprint</span>
                </IconButton>
              </div>
              <div className="at-actions" role="group" aria-label="Tools">
                {tools.map(([id, Icon, title]) => (
                  <IconButton
                    key={id}
                    title={title}
                    icon={Icon}
                    aria-pressed={id === tool}
                    disabled={!canUse && id === 'note'}
                    onClick={() => {
                      clear();
                      choose(id);
                    }}
                  />
                ))}
              </div>
              <div className="at-flex" />
              <div className="at-actions at-zoom">
                <IconButton
                  title="Zoom out"
                  icon={Minus}
                  onClick={() => camera.current.zoomBy(1 / 1.22)}
                />
                <button
                  ref={zoomLabel}
                  title="Reset to 100%"
                  onClick={() => camera.current.zoomTo(1)}
                >
                  100%
                </button>
                <IconButton
                  title="Zoom in"
                  icon={Plus}
                  onClick={() => camera.current.zoomBy(1.22)}
                />
                <IconButton
                  title="Fit whole office · F"
                  icon={Fullscreen}
                  onClick={() => camera.current.fit()}
                />
                <IconButton
                  title="Find me"
                  icon={Crosshair}
                  onClick={() => camera.current.home()}
                />
              </div>
            </div>
            <div className="at-drawing">
              <Plan
                blueprint={blueprint}
                people={people}
                selected={selected}
                onSelect={focus}
                onBlank={beginPin}
                apiRef={camera}
                onZoom={scale}
                tool={tool}
              >
                {pins.map((p, i) => (
                  <g
                    key={i}
                    className="at-pin"
                    transform={'translate(' + p.x + ' ' + p.y + ')'}
                    tabIndex={0}
                    role="button"
                    aria-label={'Board pin ' + (i + 1)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        beginPin(p, p);
                      }
                    }}
                    onClick={() => beginPin(p, p)}
                  >
                    <title>{p.text.slice(pinPrefix.length)}</title>
                    <g style={{ transform: 'scale(var(--pin-scale,1))' }}>
                      <path
                        d="M0 0L-13 -17A16 16 0 1 1 13 -17Z"
                        fill="#ffc65d"
                        stroke="#132a44"
                        strokeWidth="2"
                      />
                      <text textAnchor="middle" y="-21">
                        {i + 1}
                      </text>
                    </g>
                  </g>
                ))}
              </Plan>
              {tool === 'note' && (
                <div className="at-hint" role="status">
                  Tap anywhere to pin a note to Donna’s board.
                </div>
              )}
              {problemText && (
                <div role="alert" className="at-error">
                  {problemText}
                  <button
                    onClick={() => {
                      warn('');
                      reload();
                    }}
                  >
                    Refresh
                  </button>
                </div>
              )}
              {person && (
                <div
                  key={person.id}
                  role="region"
                  className="at-detail"
                  aria-label={person.name + ' inspector'}
                >
                  <div className="at-label">
                    Team member
                    <IconButton
                      icon={X}
                      title="Close inspector"
                      onClick={clear}
                    />
                  </div>
                  <div className="at-bio">
                    <Face i={person.i} size={58} />
                    <div>
                      <b>{person.name}</b>
                      <div>{person.role}</div>
                    </div>
                  </div>
                  <div className="at-state">
                    <i className={'at-signal ' + person.state} />
                    {person.state === 'idle'
                      ? 'Available'
                      : person.state === 'blocked'
                        ? 'Needs attention'
                        : person.state === 'done'
                          ? 'Delivered'
                          : 'In progress'}
                  </div>
                  {person.job && (
                    <button
                      className="at-last"
                      onClick={() => open('Runs', { jobId: person.job.id })}
                    >
                      <span>
                        {person.job.brief}
                        <small>
                          {person.job.cursor} / {person.job.total} turns ·{' '}
                          {person.job.state}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                  )}
                  <button
                    className="at-cta"
                    onClick={() => open('Assign', { agent: person.id })}
                  >
                    <Network />
                    Assign task
                  </button>
                  <button onClick={() => board(person.id)}>
                    <PanelsTopLeft />
                    Open whiteboard
                  </button>
                  {person.id === 'donna' && (
                    <button onClick={() => open('Chat')}>
                      <ArrowUpRight />{' '}
                      {hasDirector ? 'Talk to Donna' : 'Open Donna’s panel'}
                    </button>
                  )}
                </div>
              )}
              {editing && (
                <form
                  className="at-detail"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save();
                  }}
                >
                  <div className="at-label">
                    DONNA’S BOARD
                    <IconButton
                      type="button"
                      title="Cancel pin"
                      icon={X}
                      disabled={saving}
                      onClick={clear}
                    />
                  </div>
                  <label>
                    Floor note
                    <textarea
                      aria-label="Floor note"
                      rows={5}
                      autoFocus
                      maxLength={1000}
                      value={editing.text}
                      onChange={(e) =>
                        edit({ ...editing, text: e.target.value })
                      }
                      placeholder="What should the team remember?"
                    />
                  </label>
                  <button
                    className="at-cta"
                    disabled={!editing.text.trim() || saving}
                  >
                    <Pin />
                    Save pin
                  </button>
                  {editing.old && !isBusy && (
                    <button
                      type="button"
                      disabled={saving || !editing.text.trim()}
                      onClick={() => open('Assign', { prefill: editing.text })}
                    >
                      <Network /> Use as brief
                    </button>
                  )}
                  {editing.old && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => save(true)}
                    >
                      <Trash2 />
                      Remove pin
                    </button>
                  )}
                </form>
              )}
            </div>
            <div className="at-status">
              <span>
                {hasDirector ? <Cloud /> : <HardDrive />}
                {hasDirector
                  ? workspace
                    ? 'Project office'
                    : 'Connecting…'
                  : 'On this device'}
              </span>
              <span className="at-keys">
                <kbd>WASD</kbd> Walk <i /> Drag to pan <i /> Scroll to zoom
              </span>
              <button onClick={() => board('donna')}>
                <Pin />
                {pins.length} {pins.length === 1 ? 'pin' : 'pins'}
              </button>
              <button onClick={() => open('Runs')}>
                <ClipboardList />
                {device && isBusy
                  ? device.count + '/' + device.total
                  : workspace?.active || 0}{' '}
                active
              </button>
            </div>
            <div className="at-mobilebar">
              <IconButton
                icon={Users}
                title="Team"
                onClick={() => toggle(true)}
              >
                Team
              </IconButton>
              <IconButton
                icon={Network}
                title="Assign"
                onClick={() => open('Assign')}
              >
                Assign
              </IconButton>
              <IconButton
                icon={PanelsTopLeft}
                title="Boards"
                onClick={() => open('Boards')}
              >
                Boards
              </IconButton>
              <IconButton
                icon={ClipboardList}
                title="Runs"
                onClick={() => open('Runs')}
              >
                Runs
              </IconButton>
            </div>
          </div>
        </div>
      </div>
      {hasDirector && (
        <Director
          Face={Face}
          headers={headers}
          request={request}
          close={() => desk(null)}
          update={update}
          localPanel={(payload) => {
            desk(null);
            panel({ tab: 'Brief', device: true, ...payload });
          }}
        />
      )}
      <Studio
        Face={Face}
        headers={headers}
        request={studio}
        manager={true}
        close={() => panel(null)}
        update={live}
      />
    </>
  );
}
document.body.dataset.office = 'atlas';
document.title = 'Engineer Atlas · Daftar';
document.querySelector('#map').remove();
const root = document.querySelector('#ui');
root.id = 'atlas-root';
createRoot(root).render(<Atlas />);
