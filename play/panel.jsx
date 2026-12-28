import { Director, hasDirector } from './director/Director.jsx';
import { Studio } from './studio/Studio.jsx';
import { sound, variant, track } from './feedback.js';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { create } from 'zustand';
import { ids, names, depts } from './staff.js';
import { drawPortrait, TRIM } from './art/index.js';
import {
  Map as CampusMap,
  Network,
  PanelsTopLeft,
  Blocks,
  Layers,
  ClipboardList,
  Users,
  ChevronRight,
  Plus,
  Minus,
  Scan,
  ArrowLeft,
  Hammer,
  MousePointer2,
  Command,
  MessageCircle,
  Box,
  Send,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/500.css';
import './panel.css';
export const useOffice = create(() => ({
  focus: null,
  jobs: [],
  view: 'Floor',
  zoom: 1,
  build: false,
  role: 'viewer',
  status: 'connecting',
}));
export const set = useOffice.setState;
let api;
export function Face({ i, size = 44 }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext('2d');
    c.clearRect(0, 0, 48, 48);
    drawPortrait(c, i);
  }, [i]);
  return (
    <canvas
      aria-hidden
      ref={ref}
      width="48"
      height="48"
      style={{
        width: size,
        height: size,
        background: (TRIM[ids.indexOf(i)] || '#d8aa5a') + '46',
      }}
    />
  );
}
function Roster() {
  const { jobs, studioRun } = useOffice();
  return (
    <>
      <div className="row section">
        <strong>Office team</strong>
        <small>05</small>
      </div>
      {ids.slice(0, 5).map((i, j) => {
        const mine = jobs.filter(
            (x) =>
              x.employee === names[i].toLowerCase() && x.status !== 'archived',
          ),
          job = mine.find((x) => x.blocker) || mine[0];
        return (
          <button key={i} className="person" onClick={() => api.select(i)}>
            <Face i={i} />
            <div>
              <strong>{names[i]}</strong>
              <span>{depts[j]}</span>
            </div>
            <small className={job?.status}>
              {studioRun?.active.includes(names[i].toLowerCase())
                ? 'In panel'
                : job?.status || 'Idle'}
            </small>
            <ChevronRight />
          </button>
        );
      })}
    </>
  );
}
const desk=(tab,extra={})=>set({director:{tab,...extra}});
function FloorOffice({office}) {
  return <>
    <label className="dd-address" title={office?.label+' · '+office?.title}>
      <span>{office?.label||'Daftar'}</span>
      <select aria-label="Office project" value={office?.projectId||''}
        disabled={!office?.catalog?.length}
        onChange={e=>desk('Chat',{switchProject:e.target.value})}>
        {!office?.catalog?.length&&<option value="">Main office</option>}
        {office?.catalog?.map(p=><option key={p.projectId} value={p.projectId}>{p.title} · {p.name}</option>)}
      </select>
    </label>
    <button className="dd-campus" aria-label="Campus" title="Campus (C)" onClick={()=>desk('Projects',{campus:true})}><CampusMap/><span>Campus</span></button>
  </>
}
function Background({office}){
 const current=office?.lead
 if(!office)return null
 return <button className="dd-background" onClick={()=>desk('Runs',{jobId:current?.id})}>
  <ClipboardList/>
  <span><b>{current?current.state==='blocked'?'Needs attention':current.state==='review'?'Ready to review':office.active+' active in background':'Background runs'}</b>
  <em>{current?current.cursor+' / '+current.total+' turns · '+current.brief:office.done?office.done+' completed · View history':'No active assignments'}</em>
  {current&&<progress max={current.total} value={current.cursor}/>}</span>
  <ChevronRight/>
 </button>
}
function Home() {
  const {role,office}=useOffice();
  const director=role==='manager'&&hasDirector
  return (
    <>
      <div className={director?'dispatch dd-dispatch':'dispatch'}>
        <div className="row">
          <Face i={6} size={60} />
          <div>
            <label>OPERATIONS</label>
            <h2>Donna</h2>
          </div>
        </div>{' '}
        {role === 'manager' ? (
          <>
            {director?<><p>Check on a project, leave a brief or put the team to work.</p>
            <button className="dd-talk" aria-label="Talk to Donna" aria-keyshortcuts="T" title="Talk to Donna (T)" onClick={()=>desk('Chat')}><MessageCircle/>Talk to Donna <kbd aria-hidden>T</kbd></button>
            <div className="dd-pair">
             <button onClick={()=>desk('Assign')}><Network/>Assign</button>
             <button onClick={()=>desk('Boards')}><PanelsTopLeft/>Boards</button>
            </div></>:<>
            <div className="engine">AI office · 2 min per turn</div>
            <p>Give me a brief. I’ll run the team and bring back a file for review.</p></>}
            <div className={director?'dd-pair dd-legacy':undefined}>
            <button
              className={director?'dd-panel':'primary'}
              onClick={() => set({ studio: { tab: 'Brief' } })}
            >
              <Network />
              Start a panel
            </button>
            <button
              className="quick-tools"
              onClick={() => {
                api.select(6);
                set({ compose: true });
              }}
            >
              <Plus />
              Office tools
            </button>
            </div>
          </>
        ) : (
          <p>Explore the studio and inspect your team’s work.</p>
        )}
      </div>
      {director&&<Background office={office}/>}
      {!hasDirector&&document.querySelector('meta[name=daftar-guest]')&&<a className="dd-guest" target="_top" href="/signin-with-chatgpt?returnTo=%2F">Sign in to save projects ↗</a>}
      <Roster />
      <Ledger />
    </>
  );
}
function App() {
  const {
    view,
    focus,
    zoom,
    build,
    status,
    role,
    studio,
    studioRun,
    director,
    office,
    features,
  } = useOffice();
  useEffect(() => {
    if(!hasDirector||role!=='manager')return;
    const follow=()=>{
      const match=location.hash.match(/^#run=([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/);
      if(match)desk('Runs',{linkedRun:match[1]});
    };
    follow();
    window.addEventListener('hashchange',follow);
    return ()=>window.removeEventListener('hashchange',follow);
  },[role]);
  useEffect(() => {
    if (__PORTABLE__) {
      set({ features: { portable: true } });
      return;
    }
    fetch('/features', { headers: api.headers() })
      .then((r) => r.json())
      .then((features) => set({ features }))
      .catch(() => {});
  }, []);
  return (
    <>
      <header className={hasDirector?'dd-header':undefined}>
        <b className="logo" title="Daftar 2.0">
          <Blocks />
          Daftar<sup>2.0</sup>
        </b>
        <nav>
          {[
            ['Floor', Layers],
            ['Queue', ClipboardList],
            ['Team', Users],
            ['Notes', MessageCircle],
          ].map(([tab, Icon]) => (
            <button
              key={tab}
              aria-label={tab}
              className={view === tab ? 'chosen' : ''}
              onClick={() => {
                api.select(null);
                set({ view: tab });
              }}
            >
              <Icon />
              {tab === 'Floor'
                ? 'Office floor'
                : tab === 'Queue'
                  ? 'Work queue'
                  : tab}
            </button>
          ))}
        </nav>
        <div className="identity">
          <small>{status}</small>
          <Face i={5} size={36} />
          {role}
        </div>
      </header>
      {hasDirector&&role==='manager'&&<Director Face={Face} headers={api.headers} request={director} close={()=>set({director:null})} update={office=>set({office})} localPanel={payload=>set({director:null,studio:{tab:'Brief',device:true,...payload}})}/>}
      <Studio
        Face={Face}
        headers={api.headers}
        request={studio}
        manager={role === 'manager'}
        local={features?.localPanel}
        close={() => set({ studio: null })}
        update={(studioRun) => set({ studioRun })}
      />
      <Returns />
      <div className={'floorbar'+(hasDirector&&role==='manager'?' dd-floorbar':'')}>
        {hasDirector&&role==='manager'?<FloorOffice office={office}/>:<label><i /> MAIN OFFICE</label>}
        <button
          disabled={role !== 'manager'}
          className={build ? 'chosen' : ''}
          onClick={() => {
            api.build(!build);
            set({ build: !build });
          }}
        >
          <Hammer />
          {build ? 'Done' : 'Build'}
        </button>
      </div>
      <div className="control">
        <button aria-label="Zoom out" onClick={() => api.scale(zoom - 0.1)}>
          <Minus />
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button aria-label="Zoom in" onClick={() => api.scale(zoom + 0.1)}>
          <Plus />
        </button>
        <button aria-label="Fit floor" onClick={api.fit}>
          <Scan />
        </button>
      </div>
      <Guide />
      <aside className={hasDirector?'dd-sidebar':undefined} data-layout={variant}>
        {hasDirector&&role==='manager'&&(focus!=null||view!=='Floor')&&<div className="dd-return">
          <button onClick={()=>desk('Chat')}><MessageCircle/>Talk to Donna</button>
          <button onClick={()=>desk('Runs')}><ClipboardList/>{office?.active?office.active+' active':'Runs'}</button>
        </div>}
        {studioRun && (
          <button
            className="studio-resume"
            onClick={() => set({ studio: { tab: 'Run' } })}
          >
            Panel · {studioRun.status} · {studioRun.count}/{studioRun.total}{' '}
            <ChevronRight />
          </button>
        )}
        {focus != null ? (
          <Details key={focus} i={focus} />
        ) : view === 'Notes' ? (
          <Notes />
        ) : view === 'Team' ? (
          <>
            <Roster />
            <Classic />
          </>
        ) : view === 'Queue' ? (
          <>
            <button onClick={() => set({ studio: { tab: 'History' } })}>
              Panel history
            </button>
            <Queue />
          </>
        ) : (
          <Home />
        )}
      </aside>
    </>
  );
}
export function mount(actions) {
  api = actions;
  createRoot(document.getElementById('ui')).render(<App />);
}
import { useVirtualizer } from '@tanstack/react-virtual';
import '@fontsource-variable/noto-sans-jp';
function Queue() {
  const { jobs } = useOffice(),
    ref = useRef();
  const v = useVirtualizer({
    count: jobs.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 84,
    overscan: 4,
  });
  return (
    <>
      <h2>Work queue</h2>
      {!jobs.length && (
        <p>Nothing waiting. Open a brief to plan the first assignment.</p>
      )}
      <div className="list" ref={ref}>
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map(({ index, start }) => {
            const j = jobs[index];
            return (
              <button
                key={j.id}
                style={{ top: start }}
                onClick={() => {
                  api.select(
                    names.findIndex((n) => n.toLowerCase() === j.employee),
                  );
                  set({ jobId: j.id });
                }}
              >
                <span>
                  {j.employee} · {j.status}
                </span>
                <b>{j.prompt}</b>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
function Details({ i }) {
  const { jobs, jobId, role, compose } = useOffice();
  const [tab, change] = useState('Tasks');
  const who = names[i].toLowerCase(),
    mine = jobs.filter((j) => j.employee === who),
    job =
      mine.find((j) => j.id === jobId) ||
      mine.find((j) => j.status === 'blocked') ||
      mine[0];
  const active = mine.filter(
    (j) => !['shipped', 'archived'].includes(j.status),
  );
  return (
    <>
      <button className="back" onClick={() => api.select(null)}>
        <ArrowLeft />
        Back
      </button>
      <div className="row">
        <Face i={i} size={56} />
        <div>
          <label>{depts[ids.indexOf(i)].toUpperCase()}</label>
          <h2>{names[i]}</h2>
        </div>
      </div>
      {role === 'manager' && (
        <div className="mini-board">
          <button onClick={() => set({ studio: { person: who } })}>
            <Network />
            {who === 'donna' ? 'Donna solo' : 'Run panel'}
          </button>
          {hasDirector&&<button onClick={()=>desk('Boards',{board:who})}><PanelsTopLeft/>Project board</button>}
          <button onClick={() => set({ studio: { board: who } })}>
            <PanelsTopLeft />
            {hasDirector?'Device board':'Whiteboard'}
          </button>
        </div>
      )}
      {!compose && job?.blocker && (
        <div role="alert" className="stop">
          ⛔ Blocked<p>{job.blocker}</p>
        </div>
      )}
      <div className="tabs">
        {['Tasks', 'Progress', 'Skills', 'Mood'].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => change(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Tasks' && (
        <>
          {job && !compose ? (
            <>
              <button
                className="template"
                onClick={() => set({ compose: true })}
              >
                <Plus />
                New assignment
              </button>
              <Order key={job.id + ':' + job.revision} job={job} />
            </>
          ) : (
            <>
              {job && (
                <button onClick={() => set({ compose: false })}>
                  Return to task
                </button>
              )}
              <Brief i={i} key={i} />
            </>
          )}
        </>
      )}
      {tab === 'Progress' &&
        (job ? <Timeline job={job} /> : <p>Run a task to see its timeline.</p>)}
      {tab === 'Skills' && <Skills i={i} />}
      {tab === 'Mood' && (
        <>
          <h3>
            {active.length > 3
              ? 'Heavy load'
              : active.length
                ? 'Engaged'
                : 'Available'}
          </h3>
          <p>
            Workload estimate from {active.length} open orders. Actual mood
            unknown.
          </p>
        </>
      )}
    </>
  );
}
function Timeline({ job }) {
  const dates = job.events.map((e) => Date.parse(e.at)),
    base = dates[0],
    end = dates.at(-1);
  return (
    <>
      <h3>
        {job.steps.filter((s) => s.done).length} / {job.steps.length} checks
      </h3>
      {job.events.map((e, i) => (
        <div className="span" key={i}>
          <b>{e.kind}</b> · {new Date(e.at).toLocaleTimeString()}
          <div
            style={{
              marginLeft: (90 * (dates[i] - base)) / (end - base || 1) + '%',
              width:
                Math.max(
                  2,
                  (90 * ((dates[i + 1] || end) - dates[i])) / (end - base || 1),
                ) + '%',
            }}
          />
          {e.detail}
        </div>
      ))}
    </>
  );
}
function Skills({ i }) {
  const { profile, memory = [], skills = [], role } = useOffice();
  if (!profile) return <p>Waiting for the office…</p>;
  const counts = ['restart', 'report', 'layout'].map((k) =>
    skills.some((s) => s.name.startsWith(k)) ? 1 : 0,
  );
  return (
    <>
      <h3>{profile.focus}</h3>
      <label>REVIEWED PREFLIGHTS</label>
      <svg
        viewBox="0 0 220 146"
        role="img"
        aria-label="Restart, report and layout skill coverage"
        style={{ width: '100%', height: 146 }}
      >
        <path
          d="M110 24L48 114H172Z M110 84V24 M110 84L48 114 M110 84L172 114"
          stroke="#bbc5b5"
          fill="#efe7d6"
        />
        <polygon
          points={counts
            .map((v, i) => (v ? ['110,24', '48,114', '172,114'][i] : '110,84'))
            .join(' ')}
          fill="#33746266"
          stroke="#32786b"
        />
        {['Restart', 'Report', 'Layout'].map((k, i) => (
          <text
            key={k}
            textAnchor="middle"
            x={[110, 48, 172][i]}
            y={i ? 134 : 16}
            fontSize="13"
          >
            {k} {counts[i]}
          </text>
        ))}
      </svg>
      {!skills.length && (
        <p>Accept a verified order to retain its checklist.</p>
      )}
      {skills.map((s) => (
        <p key={s.id}>
          {s.name} v{s.version}{' '}
          {role === 'manager' && (
            <button
              onClick={() =>
                api.command({
                  action: 'retire',
                  id: s.id,
                  employee: names[i].toLowerCase(),
                })
              }
            >
              Retire
            </button>
          )}
        </p>
      ))}
      <h3>Recent memory</h3>
      {!memory.length && <p>No observations recorded.</p>}
      {memory.map((m, j) => (
        <p key={j}>
          <small>{m.kind}</small> {m.detail}
        </p>
      ))}
    </>
  );
}
const prompts = [
  'Repair the restart checkpoint',
  'Validate the office layout',
  'Prepare a budget report',
];
import { examples, recommend } from './v2/directory.js';
function Brief({ i }) {
  const { providers = [], features, online, role } = useOffice();
  const [text, write] = useState(''),
    [source, attach] = useState(''),
    [owner, assign] = useState(i),
    [family, choose] = useState('writing'),
    [provider, route] = useState('local'),
    [pending, busy] = useState(false),
    [plan, show] = useState(null),
    [native, opt] = useState(false);
  const human = ids.indexOf(owner),
    suggested = recommend(text),
    mode = providers.find((p) => p.id === provider);
  const generate = ['writing', 'summary'].includes(family);
  const ready =
    online &&
    !pending &&
    text.trim() &&
    (!generate || mode?.enabled) &&
    (family !== 'summary' || source.trim());
  if (role !== 'manager') return <p>Viewing shared work</p>;
  function example(n) {
    choose(n === 3 ? 'summary' : n === 4 ? 'report' : 'writing');
    write(examples[n]);
    show(null);
    if (n === 3)
      attach(
        'Pilot feedback: 12 teammates tested the new office. Two reported small text. Four requested a search shortcut. No names were collected.',
      );
  }
  async function submit(model) {
    if (!ready) return;
    busy(true);
    try {
      const input = { employee: names[owner].toLowerCase(), prompt: text };
      if (model) {
        const timer = setTimeout(api.refresh, 180);
        try {
          show((await api.request('plan', input)).plan);
        } finally {
          clearTimeout(timer);
          api.refresh();
        }
        return;
      }
      const l = api.layout();
      const job = await api.command({
        action: 'draft',
        ...input,
        family,
        provider: generate ? provider : undefined,
        source: family === 'summary' ? source : undefined,
        native: native && family === 'summary',
        planId: plan?.family === family ? plan.id : undefined,
        layout:
          family === 'layout'
            ? {
                width: 64,
                height: 40,
                tiles: [...l.rooms, ...l.tiles].map(({ x, y }) => ({ x, y })),
              }
            : undefined,
      });
      if (job) {
        write('');
        show(null);
        api.select(owner);
        set({ jobId: job.id, compose: false });
      }
    } catch (e) {
      api.notify(e.message);
    } finally {
      busy(false);
    }
  }
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <label>
        ASSIGN TO
        <select
          disabled={pending}
          aria-label="Assign to"
          value={owner}
          onChange={(e) => {
            assign(+e.target.value);
            show(null);
          }}
        >
          {ids.map((n, j) => (
            <option key={n} value={n}>
              {names[n]} · {depts[j]}
            </option>
          ))}
        </select>
      </label>
      <label>
        DELIVERABLE
        <select
          aria-label="Deliverable"
          disabled={pending}
          value={family}
          onChange={(e) => {
            choose(e.target.value);
            show(null);
          }}
        >
          <option value="writing">
            {features?.portable ? 'Structured brief' : 'Written document'}
          </option>
          <option value="summary">Source summary</option>
          <option value="layout">Layout validation</option>
          <option value="report">Budget report</option>
          <option value="restart">Sample checkpoint repair</option>
        </select>
      </label>
      <textarea
        value={text}
        onChange={(e) => {
          write(e.target.value);
          show(null);
        }}
        required
        maxLength={1200}
        disabled={pending}
        aria-label="Assignment"
        placeholder="What do you need delivered?"
      />
      {family === 'summary' && (
        <textarea
          aria-label="Source"
          placeholder="Paste the source text here"
          required
          maxLength={3000}
          value={source}
          onChange={(e) => attach(e.target.value)}
        />
      )}
      {suggested != null && ids[suggested] !== owner && suggested !== 5 && (
        <button
          className="template"
          type="button"
          onClick={() => {
            assign(ids[suggested]);
            show(null);
          }}
        >
          Route to {names[ids[suggested]]} · {depts[suggested]}
        </button>
      )}
      {generate && !features?.portable && (
        <label>
          MODEL
          <select
            aria-label="Model"
            disabled={pending}
            value={provider}
            onChange={(e) => {
              route(e.target.value);
              show(null);
            }}
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id} disabled={!p.enabled}>
                {p.id === 'local'
                  ? 'Local Qwen'
                  : p.id === 'openai'
                    ? 'OpenAI'
                    : 'Claude'}
                {p.enabled ? '' : ' · not configured'}
              </option>
            ))}
          </select>
        </label>
      )}
      {generate && features?.portable && (
        <p className="hint">
          Runs in this browser.{' '}
          {family === 'writing'
            ? 'Organizes your input into a structured brief.'
            : 'Selects key sentences from your source.'}
        </p>
      )}
      {family === 'summary' && features?.portable && (
        <label>
          <input
            type="checkbox"
            checked={native}
            onChange={(e) => opt(e.target.checked)}
          />{' '}
          Use browser AI if supported. May download a model.
        </label>
      )}
      {generate && !mode?.enabled && (
        <p>
          Model unavailable. Configure a provider or select a built-in check.
        </p>
      )}
      <button className="primary" disabled={!ready}>
        Draft order <ChevronRight />
      </button>
      <button
        type="button"
        className="template"
        disabled={pending}
        onClick={() => example(human)}
      >
        Try a {depts[human]} example <ArrowUpRight />
      </button>
      <details>
        <summary>Built-in checks</summary>
        {prompts.map((p, index) => (
          <button
            type="button"
            disabled={pending}
            className="template"
            key={p}
            onClick={() => {
              choose(['restart', 'layout', 'report'][index]);
              write(p);
              show(null);
            }}
          >
            {p}
          </button>
        ))}
      </details>
      {features?.planner && (
        <button type="button" disabled={!ready} onClick={() => submit(true)}>
          {pending ? 'Planning…' : 'Plan with local AI'}
        </button>
      )}
      {plan && (
        <>
          <h3>Suggested by {plan.model}</h3>
          <small>
            {plan.family} · {plan.cached ? 'Cached' : 'Local inference'}
          </small>
          <ol>
            {plan.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {plan.family !== family && (
            <p>This is advisory. Your chosen deliverable remains unchanged.</p>
          )}
        </>
      )}
    </form>
  );
}
const nextAction = {
  draft: ['approve', 'Approve & run'],
  blocked: ['fixture', 'Use checkpoint save'],
  review: ['review', 'Verify artifact'],
  verified: ['accept', 'Accept work'],
  accepted: ['ship', 'Release locally'],
};
function Order({ job }) {
  const { role, online, features } = useOffice(),
    [pending, busy] = useState(false);
  const next = nextAction[job.status];
  const [consent, confirm] = useState(false);
  const paid =
    job.status === 'draft' && job.provider && job.provider !== 'local';

  async function run(action) {
    busy(true);
    try {
      const timer = setTimeout(api.refresh, 150);
      try {
        await api.command({
          action,
          id: job.id,
          expectedRevision: job.revision,
          ...(action === 'approve' && job.provider && job.provider !== 'local'
            ? {
                consent: true,
                maxMicros: job.usage.estimatedMicros,
                quoteId: job.usage.quoteId,
              }
            : {}),
        });
      } finally {
        clearTimeout(timer);
        api.refresh();
      }
    } finally {
      busy(false);
    }
  }
  return (
    <section className={'order ' + job.status + '-order'}>
      <small className={job.status}>{job.status}</small>
      <h3>{job.prompt}</h3>
      {job.source && (
        <details>
          <summary>Source text</summary>
          <p>{job.source}</p>
        </details>
      )}
      {job.proposal && (
        <details>
          <summary>AI plan · {job.proposal.family}</summary>
          <ol>
            {job.proposal.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </details>
      )}
      {job.status === 'draft' && (
        <p className="hint">
          {features?.portable
            ? 'Runs on this device'
            : job.provider
              ? 'Generates text with ' + job.model
              : job.family === 'restart'
                ? 'Bundled checkpoint repair' +
                  (features?.git ? ' with isolated Git tests' : '')
                : job.family === 'layout'
                  ? 'Checks floor bounds and duplicate positions'
                  : 'Reads the workspace ledger'}
          .{' '}
          {job.provider && job.provider !== 'local'
            ? 'Paid API request on approval.'
            : 'No external spend.'}
        </p>
      )}
      {job.status === 'working' && (
        <p role="status">Writing the delivery… You can keep walking.</p>
      )}
      {job.steps.map((s) => (
        <div className="step" key={s.name}>
          {s.done ? <Check /> : <span>○</span>}
          {s.name}
        </div>
      ))}
      <p>{job.events.at(-1).detail}</p>
      <div className="receipt">
        {job.difficulty} ·{' '}
        {usd(job.usage.settledMicros ?? job.usage.estimatedMicros)}{' '}
        {job.usage.reconciliation}
        {job.quality != null ? ' · ' + job.quality + '% checks passed' : ''}
      </div>
      {job.artifact?.text && <DocumentResult job={job} />}
      {job.artifact && <Evidence job={job} />}
      {paid && (
        <label className="consent">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => confirm(e.target.checked)}
          />{' '}
          Send the brief, revision instructions, role and attached source to{' '}
          {job.provider} ({job.model}) and authorize up to{' '}
          {usd(job.usage.estimatedMicros)} for this run.
        </label>
      )}
      {role === 'manager' && next && (
        <>
          {(job.status !== 'blocked' || job.family === 'restart') && (
            <button
              className="primary"
              disabled={pending || !online || (paid && !consent)}
              onClick={() => run(next[0])}
            >
              {job.status === 'draft' &&
              job.provider &&
              job.provider !== 'local'
                ? 'Approve up to ' + usd(job.usage.estimatedMicros)
                : next[1]}
            </button>
          )}
          {job.status === 'blocked' && !job.meeting && (
            <button disabled={pending} onClick={() => run('meeting')}>
              Decision meeting
            </button>
          )}
          <button disabled={pending} onClick={() => run('archive')}>
            Archive
          </button>
        </>
      )}
      {role === 'manager' && ['draft', 'review'].includes(job.status) && (
        <Handoff job={job} />
      )}
      {job.versions?.map((v, i) => (
        <details key={i}>
          <summary>
            Version {i + 1} · {v.note}
          </summary>
          <PriorVersion version={v} job={job} index={i} />
        </details>
      ))}
      {job.meeting && (
        <details>
          <summary>Meeting notes</summary>
          {job.meeting.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </details>
      )}
    </section>
  );
}
function Evidence({ job }) {
  const { manifest, digest } = job.artifact;
  async function download() {
    try {
      const bytes = await api.request('artifact/' + job.id);
      if (digest !== bytes.digest) throw Error('Artifact changed');
      const a = document.createElement('a');
      a.download = 'daftar-' + job.family + '-' + job.id + '.json';
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(bytes, null, 2)], {
          type: 'application/json',
        }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      api.notify(e.message);
    }
  }
  return (
    <>
      <details>
        <summary>Evidence · {manifest.checks.length} checks</summary>
        {manifest.checks.map((c) => (
          <p key={c.name}>
            {c.pass ? '✓' : '×'} {c.name}
          </p>
        ))}
        <label>REVIEWER · {job.reviewer.toUpperCase()}</label>
        {job.artifact.patch && <pre>{job.artifact.patch}</pre>}
        {job.release && (
          <p>Local release · {new Date(job.release.at).toLocaleString()}</p>
        )}
        <p>{digest.slice(0, 16)}</p>
      </details>
      <button onClick={download}>Download artifact</button>
    </>
  );
}
function usd(m) {
  return m == null
    ? 'Pending'
    : '$' + (m / 1e6).toFixed(6).replace(/(\.\d\d\d*?)0+$/, '$1');
}
function Ledger() {
  const { budget: b, role } = useOffice();
  if (!b) return null;
  return (
    <details className="ledger">
      <summary>Budget · {usd(b.settledMicros)} spent</summary>
      <p>
        {usd(b.remainingMicros)} left · {usd(b.reservedMicros)} reserved
      </p>
      <p>
        {b.accepted} accepted ·{' '}
        {b.perAcceptedMicros == null
          ? 'No settled average'
          : usd(b.perAcceptedMicros) + ' per acceptance'}
      </p>
      {role === 'manager' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            api.command({
              action: 'cap',
              id: 'local',
              amount: Math.round(Number(e.target.cap.value) * 1e6),
              expectedLimit: b.limitMicros,
            });
          }}
        >
          <label>
            PLANNING LIMIT · USD
            <input
              name="cap"
              type="number"
              min="0"
              max="1000000"
              step=".000001"
              key={b.limitMicros}
              defaultValue={b.limitMicros / 1e6}
              required
            />
          </label>
          <button>Set limit</button>
        </form>
      )}
      <p>
        Local tasks have no provider fee. A limit cannot enable external
        spending.
      </p>
    </details>
  );
}
function Returns() {
  const rows = useOffice((s) => s.jobs).filter((j) => j.status === 'blocked');
  return rows.length ? (
    <details className="returns">
      <summary>{rows.length} blocked</summary>
      {rows.map((j) => (
        <button
          key={j.id}
          onClick={(e) => {
            e.currentTarget.parentElement.open = false;
            api.select(names.findIndex((n) => n.toLowerCase() === j.employee));
            set({ jobId: j.id });
          }}
        >
          {j.employee} · {j.blocker}
        </button>
      ))}
    </details>
  ) : null;
}
function Notes() {
  const { comments = [], role } = useOffice();
  return (
    <>
      <h2>{__PORTABLE__ ? 'My notes' : 'Floor notes'}</h2>
      {role === 'manager' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.note;
            if (field.value.trim() && api.comment(field.value.trim()))
              field.value = '';
            else api.notify('Connect to post a note');
          }}
        >
          <textarea
            name="note"
            aria-label="Floor note"
            placeholder="Write a floor note"
            required
            maxLength={400}
          />
          <button className="primary">
            <Send />
            Post note
          </button>
        </form>
      )}
      {!comments.length && <p>No notes yet.</p>}
      {comments
        .slice()
        .reverse()
        .map((c) => (
          <div className="note" key={c.id}>
            <label>
              {c.author} · {new Date(c.at).toLocaleTimeString()}
            </label>
            <p>{c.text}</p>
          </div>
        ))}
    </>
  );
}
function Classic() {
  const { features, role } = useOffice();
  const [list, replace] = useState([]);
  useEffect(() => {
    if (!features?.classic || role !== 'manager') return;
    let open = true;
    fetch('/api/bootstrap')
      .then((r) => r.json())
      .then((data) => {
        if (open)
          replace(
            (data.workspaces || []).map((w) => ({
              name: w.name,
              agents: w.agents
                .filter((a) =>
                  w.companies.some((c) => !c.restricted && c.id === a.company),
                )
                .map((a) => ({ name: a.name, status: a.status })),
            })),
          );
      })
      .catch(() => api.notify('Could not read local office'));
    return () => {
      open = false;
    };
  }, [features, role]);
  if (!features?.classic || role !== 'manager') return null;
  return (
    <>
      <h3>Daftar workspaces</h3>
      <a href="/classic">Open classic office ↗</a>
      <p className="hint">
        Local workspace records. Office assignments stay separate.
      </p>
      {list.map((w, i) => (
        <details key={i}>
          <summary>
            {w.name} · {w.agents.length} employees
          </summary>
          {w.agents.map((a, j) => (
            <p key={j}>
              {a.name} · {a.status}
            </p>
          ))}
        </details>
      ))}
    </>
  );
}
import { Volume2, VolumeX, BookOpen, X } from 'lucide-react';
function Guide() {
  const [open, toggle] = useState(false),
    [on, mute] = useState(false),
    [analytics, consent] = useState(
      localStorage.getItem('daftar.measure') === 'yes',
    );
  const { budget, role } = useOffice();
  useEffect(() => {
    const escape = (e) => {
      if (e.key === 'Escape') toggle(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  return (
    <>
      <div className="guide">
        {!!budget?.accepted && <strong>★ {budget.accepted} XP</strong>}
        <button
          aria-label={on ? 'Mute' : 'Enable sound'}
          aria-pressed={on}
          onClick={async () => {
            try {
              await sound(!on);
              mute(!on);
            } catch {
              api.notify('Audio unavailable');
            }
          }}
        >
          {on ? <Volume2 /> : <VolumeX />}
        </button>
        <button aria-expanded={open} onClick={() => toggle(!open)}>
          <BookOpen />
          Field guide
        </button>
      </div>
      {open && (
        <section className="manual">
          <button
            className="close"
            aria-label="Close guide"
            onClick={() => toggle(false)}
          >
            <X />
          </button>
          <label>DAFTAR · FORM 01</label>
          <h2>First shift</h2>
          <p>
            Click a clear tile or walk with WASD. Drag to pan and scroll to
            zoom. Select a teammate from the floor or roster.
          </p>
          <ol>
            {hasDirector&&<li>Press T to talk to Donna, C to visit the campus or R to check background runs. Project boards are shared with the office. Device boards stay in this browser.</li>}
            <li>
              Press N to start a panel. Pick two to five specialists or run
              Donna solo.
            </li>
            <li>Use a whiteboard to leave reference notes for an agent.</li>
            <li>
              Each agent has up to two minutes per round. Keep this tab open.
            </li>
            <li>
              Review the file, edit it and download it or export a new Git
              branch. Office tools handle individual orders.
            </li>
          </ol>
          {role === 'manager' && (
            <button
              className="primary"
              onClick={() => {
                track('guide');
                api.select(0);
                toggle(false);
              }}
            >
              Go to Daisy <ChevronRight />
            </button>
          )}
          <p>
            Build in open corridors. Floor tiles at doorways increase walking
            speed. Keep each desk reachable.
          </p>
          <label>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => {
                consent(e.target.checked);
                localStorage.setItem(
                  'daftar.measure',
                  e.target.checked ? 'yes' : 'no',
                );
              }}
            />{' '}
            Count actions on this device
          </label>
          {analytics && (
            <p className="hint">
              Layout {variant} ·{' '}
              {localStorage.getItem('daftar.' + variant + '.draft') || 0} drafts
              · {localStorage.getItem('daftar.' + variant + '.accept') || 0}{' '}
              accepted. No prompts collected.
            </p>
          )}
        </section>
      )}
    </>
  );
}
function DocumentResult({ job }) {
  const dialog = useRef(),
    text = job.artifact.text;
  function save() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([text], { type: 'text/plain;charset=utf-8' }),
    );
    a.download = 'daftar-' + job.employee + '-' + job.family + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  return (
    <>
      <article className="delivery">{text}</article>
      <button onClick={() => dialog.current.showModal()}>
        <Scan />
        Read
      </button>
      <button onClick={save}>Save text</button>
      <dialog className="reader" ref={dialog}>
        <button
          className="close"
          onClick={() => dialog.current.close()}
          aria-label="Close document"
        >
          <X />
        </button>
        <label>DELIVERY · {job.employee.toUpperCase()}</label>
        <h2>{job.prompt}</h2>
        <p>{text}</p>
        <button onClick={save}>Save text</button>
      </dialog>
    </>
  );
}
function Handoff({ job }) {
  const [note, write] = useState(''),
    [to, assign] = useState(''),
    [busy, wait] = useState(false);
  async function act(action) {
    wait(true);
    try {
      const updated = await api.command({
        action,
        id: job.id,
        expectedRevision: job.revision,
        note,
        to,
      });
      if (updated) {
        api.select(
          names.findIndex((n) => n.toLowerCase() === updated.employee),
        );
        set({ jobId: job.id });
      }
    } finally {
      wait(false);
    }
  }
  return (
    <details className="handoff">
      <summary>
        {job.status === 'draft' ? 'Change owner' : 'Feedback and reviewer'}
      </summary>
      <textarea
        value={note}
        placeholder="What should change?"
        maxLength={400}
        aria-label="Handoff note"
        onChange={(e) => write(e.target.value)}
      />
      {job.status === 'review' && job.artifact?.text && (
        <button disabled={busy || !note.trim()} onClick={() => act('revise')}>
          Request revision
        </button>
      )}
      <select
        aria-label="Transfer to"
        value={to}
        onChange={(e) => assign(e.target.value)}
      >
        <option value="">
          Choose {job.status === 'draft' ? 'owner' : 'reviewer'}
        </option>
        {ids
          .map((n) => names[n])
          .filter(
            (n) =>
              n.toLowerCase() !== job.employee &&
              (job.status === 'draft' || n.toLowerCase() !== job.reviewer),
          )
          .map((n) => (
            <option key={n} value={n.toLowerCase()}>
              {n}
            </option>
          ))}
      </select>
      <button
        disabled={busy || !note.trim() || !to}
        onClick={() => act('handoff')}
      >
        Transfer
      </button>
    </details>
  );
}
function PriorVersion({ version, job, index }) {
  const [text, read] = useState(version.artifact?.text);
  return text ? (
    <p>{text}</p>
  ) : (
    <button
      onClick={async () => {
        try {
          const artifact = await api.request(
            'artifact/' + job.id + '?version=' + (index + 1),
          );
          if (artifact.digest !== version.digest)
            throw Error('Receipt changed');
          read(artifact.text);
        } catch (e) {
          api.notify(e.message);
        }
      }}
    >
      Read previous version
    </button>
  );
}
