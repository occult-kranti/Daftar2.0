import { review } from './quality.js';
import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Play,
  Check,
  Plus,
  Timer,
  Download,
  SquarePen,
  ArrowRight,
  Network,
  ChevronRight,
  FileArchive,
  Trash2,
  CircleStop,
  History,
  PanelsTopLeft,
} from 'lucide-react';
import { directory, examples } from '../v2/directory.js';
import { Board } from './Board.jsx';
import { boardText, addBoardNote } from './board.js';
import { Flow } from './Flow.jsx';
import { Publish } from './Publish.jsx';
import { runPanel } from './engine.mjs';
import { history, download, filesFor } from './records.js';
import './studio.css';
const staff = directory.map((row) => row[1].toLowerCase());
const titles = Object.fromEntries(
  directory.map(([_, name]) => [name.toLowerCase(), name]),
);
const avatar = (id) => (id === 'donna' ? 6 : staff.indexOf(id));
const options = (n) =>
  Array.from({ length: n }, (_, i) => <option key={i}>{i + 1}</option>);
const modes = {
  device: 'Qwen · This device',
  local: 'Qwen · Office server',
  openai: 'OpenAI · GPT-5.4 mini',
  anthropic: 'Claude · Haiku 4.5',
};
const hasSite = () =>
  document.querySelector('meta[name="daftar-worker"]') !== null;
async function apiTurn(provider, headers, { system, user, signal, employee }) {
  const resp = await fetch('./api/studio/turn', {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system,
      user,
      employee,
      ...(provider === 'local' ? {} : { provider, consent: true }),
    }),
    signal,
    redirect: 'error',
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.text)
    throw Error(
      data.error ||
        'Turn unavailable. Check your connection or use Qwen on this device.',
    );
  return data.text;
}
const inFlight = (r) => ['Running', 'Preparing'].includes(r?.status);
const savedRun = (r) => (inFlight(r) ? { ...r, status: 'Interrupted' } : r);
const resultStates = {
  Preparing: 'running',
  Running: 'running',
  Delivered: 'done',
  Edited: 'done',
  'Check file': 'review',
  Stopped: 'cancelled',
  Blocked: 'blocked',
  Interrupted: 'blocked',
};
// Only send metadata to the canvas. Full handoffs and deliverables remain in
// the device history until a particular result is requested.
function summarize(run) {
  const pending = new Map(),
    completed = [];
  for (const e of run.events) {
    if (e.type === 'start') pending.set(e.turn, e);
    else pending.delete(e.turn);
    if (e.type === 'complete') completed.push(e);
  }
  const active = inFlight(run) ? [...pending.values()] : [];
  const turn = ({ employee, phase, round, turn: step }) => ({
    employee,
    phase,
    round,
    step,
  });
  const handoffs = completed
    .slice(-3)
    .reverse()
    .map((e) => {
      const lead = String(e.text || '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        ...turn(e),
        summary:
          lead.length > 160
            ? lead.slice(0, 159).replace(/[\uD800-\uDBFF]$/, '') + '…'
            : lead,
        duration: e.durationMs,
      };
    });
  return {
    device: true,
    id: run.id,
    project: run.project || null,
    brief: run.brief.slice(0, 220),
    status: run.status,
    state: resultStates[run.status] || 'blocked',
    issue:
      run.status === 'Interrupted'
        ? 'Device work stopped. Saved handoffs are available.'
        : run.error,
    created: run.time,
    updated: run.updated || run.time,
    provider: run.model,
    agents: JSON.stringify(run.agents || []),
    phases: run.phases,
    rounds: run.rounds,
    total: run.total,
    cursor: completed.length,
    active: active.map((e) => e.employee),
    activity: { current: active.length ? turn(active[0]) : null, handoffs },
  };
}
function Status({ run }) {
  const done = run.events.filter((e) => e.type === 'complete').length;
  return (
    <span className="ds-badge">
      {run.status} · {done}/{run.total}
    </span>
  );
}
export function Studio({
  Face,
  headers,
  request,
  manager,
  local,
  close,
  update,
  projectId,
  canvasControl,
}) {
  const atlas = document.body.dataset.office === 'atlas';
  const [summaries, setSummaries] = useState([]);
  const [historyReady, setHistoryReady] = useState(false);
  const historyUnavailable = useRef(false);
  const liveProject = useRef(projectId);
  liveProject.current = projectId;
  const [opening, setOpening] = useState(false);
  const visibleHere = (record) =>
    !atlas ||
    (projectId !== null && (record.project || null) === (projectId || null));
  function publish(record) {
    if (!atlas) return;
    const item = summarize(record);
    setSummaries((rows) => [item, ...rows.filter((r) => r.id !== item.id)]);
  }
  useEffect(() => {
    if (!atlas) return;
    let alive = true;
    history('getAll')
      .then((rows) => {
        if (!alive) return;
        const stored = rows
          .filter(
            (r) =>
              r?.id && Array.isArray(r.events) && typeof r.brief === 'string',
          )
          .sort((a, b) => b.time - a.time)
          .map((r) => summarize(savedRun(r)));
        setSummaries((live) => {
          const ids = new Set(live.map((r) => r.id));
          return [...live, ...stored.filter((r) => !ids.has(r.id))];
        });
      })
      .catch(() => {
        if (alive) {
          historyUnavailable.current = true;
          say('Unable to open history on this device.');
        }
      })
      .finally(() => {
        if (alive) setHistoryReady(true);
      });
    return () => {
      alive = false;
    };
  }, [atlas]);
  useEffect(() => {
    if (!atlas) return;
    const runs = summaries.filter(visibleHere);
    const latest = runs.find(inFlight) || runs[0];
    update({
      historyReady,
      runs,
      id: latest?.id,
      status: latest?.status,
      active: latest?.active || [],
      count: latest?.cursor || 0,
      total: latest?.total || 0,
    });
  }, [atlas, projectId, summaries, historyReady]);
  const [goals, plan] = useState([]),
    [edit, editing] = useState(false);
  const ref = useRef(),
    controller = useRef(),
    deviceTask = useRef(null);
  const [tab, show] = useState('Brief'),
    [board, openBoard] = useState(null),
    [team, pick] = useState(['daisy', 'arthur']),
    [brief, write] = useState(''),
    [format, ext] = useState('md'),
    [phases, phase] = useState(1),
    [rounds, round] = useState(1);
  const [model, choose] = useState('device'),
    [available, providers] = useState([]),
    [approved, consent] = useState(false),
    [useBoards, toggleBoards] = useState(true);
  const [run, setRun] = useState(null),
    [records, list] = useState([]),
    [notice, say] = useState(''),
    [progress, report] = useState(''),
    [include, more] = useState(false),
    [version, refresh] = useState(0);
  const busy = inFlight(run),
    paid = ['openai', 'anthropic'].includes(model);
  const turns = (team.length + 1) * phases * rounds;
  const selected = [...team, 'donna'];
  useEffect(() => {
    if (!atlas && local && !request?.device) choose('local');
  }, [local]);
  useEffect(() => {
    if (!atlas && hasSite())
      fetch('./api/studio/health', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => providers(d.providers || []))
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (!manager) controller.current?.abort();
  }, [manager]);
  useEffect(() => {
    setOpening(false);
    if (request?.board) {
      openBoard(request.board);
      close();
      return;
    }
    if (!request) {
      ref.current?.close();
      return;
    }
    if (atlas) {
      const linked = request.linkedRun || request.jobId;
      const person = request.agent || request.person;
      const prompt = request.prefill ?? request.brief;
      choose('device');
      consent(false);
      toggleBoards(false);
      say('');
      if (linked) {
        show('Run');
        more(false);
        editing(false);
        ref.current?.showModal();
        if (run?.id === linked && visibleHere(run)) return;
        if (busy) {
          say(
            'A device task is running. Wait for it to finish before opening a different result.',
          );
          return;
        }
        let alive = true;
        setOpening(true);
        history('get', linked)
          .then((record) => {
            if (!alive) return;
            if (!record || !visibleHere(record)) throw Error();
            setRun(savedRun(record));
            setOpening(false);
          })
          .catch(() => {
            if (!alive) return;
            say('This result is unavailable on this device or project.');
            setOpening(false);
            show('History');
          });
        return () => {
          alive = false;
        };
      }
      if (request.tab === 'History' || request.tab === 'Runs') show('History');
      else if (busy || request.tab === 'Run') show('Run');
      else {
        const team =
          person === 'donna'
            ? []
            : staff.includes(person)
              ? [person, person === 'arthur' ? 'daisy' : 'arthur']
              : ['daisy', 'arthur'];
        if (person || request.agents || request.device || prompt !== undefined)
          pick(request.agents || team);
        if (typeof prompt === 'string') write(prompt.slice(0, 4000));
        if (request.device || prompt !== undefined) {
          ext(request.format || 'md');
          round(request.rounds || 1);
          phase(request.phases || 1);
          plan(request.goals || []);
        }
        show('Brief');
      }
    } else if (request.device) {
      choose('device');
      consent(false);
      toggleBoards(false);
      say('');
      write(request.brief || '');
      pick(request.agents || ['daisy', 'arthur']);
      ext(request.format || 'md');
      round(request.rounds || 1);
      phase(request.phases || 1);
      plan(request.goals || []);
      show('Brief');
    } else if (request.person && !busy) {
      const id = request.person;
      pick(id === 'donna' ? [] : [id, id === 'arthur' ? 'daisy' : 'arthur']);
      show('Brief');
    } else if (request.tab) show(request.tab);
    ref.current?.showModal();
  }, [request, projectId]);
  useEffect(() => {
    if (tab !== 'History' || (atlas && !request)) {
      if (atlas) list((old) => (old.length ? [] : old));
      return;
    }
    let alive = true;
    history('getAll')
      .then((all) => {
        if (!alive) return;
        const rows = atlas
          ? all
              .filter(visibleHere)
              .map((r) => (run?.id === r.id && busy ? r : savedRun(r)))
          : all;
        list(rows.sort((a, b) => b.time - a.time));
      })
      .catch(() => {
        if (alive) say('Unable to open history on this device.');
      });
    return () => {
      alive = false;
    };
  }, [tab, version, projectId, atlas && !!request, atlas && busy]);
  const files = React.useMemo(() => filesFor(run, include), [run, include]);
  const last = run?.events.at(-1);
  const checks = React.useMemo(
    () => (run?.text ? review(run.text, run.brief, run.format) : []),
    [run],
  );
  function save(current) {
    history('put', current).catch(() =>
      say('Storage unavailable. Download your result before closing.'),
    );
  }
  function beginAgain(r) {
    plan(r.phaseGoals || []);
    write(r.brief);
    pick(r.agents);
    ext(r.format);
    phase(r.phases);
    round(r.rounds);
    consent(false);
    show('Brief');
    say('');
  }
  function launch() {
    if (
      !manager ||
      (atlas && projectId === null) ||
      busy ||
      controller.current ||
      team.length === 1 ||
      !brief.trim() ||
      (paid && !approved)
    )
      return;
    void execute({
      id: crypto.randomUUID(),
      brief,
      agents: team,
      phases,
      rounds,
      format,
      goals,
      model,
      useBoards,
      paid,
    });
  }

  // The canvas has no access to the modal's provider, approvals or board state.
  // A ref lock also protects two start calls before React's next render.
  React.useImperativeHandle(canvasControl, () => {
    if (!atlas) return null;
    return {
      start({
        brief,
        agents = [],
        phases = 1,
        rounds = 1,
        format = 'md',
      } = {}) {
        if (
          !manager ||
          projectId === null ||
          liveProject.current !== projectId ||
          !historyReady ||
          opening ||
          request
        )
          throw Error('Device panel is not ready.');
        if (historyUnavailable.current)
          throw Error('Unable to save device history in this browser.');
        if (busy || controller.current)
          throw Error('A device task is running.');
        if (typeof brief !== 'string' || !brief.trim() || brief.length > 4000)
          throw Error('Enter a brief of 1–4000 characters.');
        if (
          !Array.isArray(agents) ||
          agents.length === 1 ||
          agents.length > 5 ||
          new Set(agents).size !== agents.length ||
          !agents.every((id) => staff.includes(id) && id !== 'donna')
        )
          throw Error('Choose Donna alone or 2–5 different specialists.');
        if (
          !Number.isInteger(phases) ||
          phases < 1 ||
          phases > 12 ||
          !Number.isInteger(rounds) ||
          rounds < 1 ||
          rounds > 5
        )
          throw Error('Choose 1–12 phases and 1–5 rounds.');
        if (
          typeof format !== 'string' ||
          !/^\.?[a-z0-9]{1,16}$/i.test(format.trim())
        )
          throw Error('Use a file extension without a path.');
        const id = crypto.randomUUID();
        deviceTask.current = { id, projectId };
        void execute({
          id,
          brief,
          agents: [...agents],
          phases,
          rounds,
          format,
          goals: [],
          model: 'device',
          useBoards: false,
          paid: false,
        });
        return id;
      },
      stop(id) {
        const task = deviceTask.current;
        if (
          !task ||
          !controller.current ||
          task.id !== id ||
          task.projectId !== projectId ||
          liveProject.current !== projectId ||
          !manager ||
          controller.current.signal.aborted
        )
          return false;
        controller.current.abort();
        return true;
      },
    };
  });

  async function execute({
    id,
    brief,
    agents,
    phases,
    rounds,
    format,
    goals,
    model,
    useBoards,
    paid,
  }) {
    const ac = new AbortController();
    controller.current = ac;
    const signal = ac.signal;
    const turns = (agents.length + 1) * phases * rounds;
    let current = {
      phaseGoals: Array.from({ length: phases }, (_, i) => goals[i] || ''),
      brief: brief.trim(),
      phases,
      rounds,
      format: format.trim().replace(/^\./, '').toLowerCase(),
      agents,
      model,
      id,
      ...(atlas && projectId ? { project: projectId } : {}),
      time: Date.now(),
      status: 'Preparing',
      total: turns,
      events: [],
    };
    const change = (patch, persist = false) => {
      current = {
        ...current,
        ...patch,
        ...(atlas ? { updated: Date.now() } : {}),
      };
      setRun(current);
      if (atlas) publish(current);
      else
        update({
          status: current.status,
          active: current.events
            .filter(
              (e) =>
                e.type === 'start' &&
                !current.events.some(
                  (f) => f.type !== 'start' && f.turn === e.turn,
                ),
            )
            .map((e) => e.employee),
          count: current.events.filter((e) => e.type === 'complete').length,
          total: turns,
        });
      if (persist) save(current);
    };
    try {
      if (!deviceTask.current) show('Run');
      editing(false);
      say('');
      more(false);
      report('Connecting…');
      change({}, atlas);
      const boards = Object.fromEntries(
        [...agents, 'donna'].map((id) => [id, useBoards ? boardText(id) : '']),
      );
      const generate =
        model === 'device'
          ? await (
              await import('./device.js')
            ).prepareDevice(
              report,
              signal,
              hasSite() || !!document.querySelector('meta[name=daftar-guest]'),
            )
          : (data) => apiTurn(model, headers, data);
      signal.throwIfAborted();
      change({ status: 'Running' }, true);
      const result = await runPanel({
        ...current,
        signal,
        generate,
        boards,
        concurrency: paid ? agents.length || 1 : 1,
        onEvent: (event) =>
          change(
            { events: [...current.events, event] },
            event.type === 'complete',
          ),
      });
      const text = result.text.replace(
        /^```[a-z0-9_-]*\n([\s\S]*)\n```$/i,
        '$1',
      );
      change(
        {
          status: review(text, current.brief, current.format).length
            ? 'Check file'
            : 'Delivered',
          text,
        },
        true,
      );
    } catch (e) {
      change(
        {
          status: signal.aborted ? 'Stopped' : 'Blocked',
          error: signal.aborted
            ? 'Stopped by manager. Completed handoffs are saved.'
            : e.message || 'Unable to start AI.',
        },
        true,
      );
    } finally {
      controller.current = null;
      deviceTask.current = null;
      report('');
      consent(false);
    }
  }
  const valid = /^\.?[a-z0-9]{1,16}$/i.test(format.trim());
  function pin(id, text) {
    try {
      addBoardNote(id, text);
      openBoard(id);
    } catch (e) {
      say(e.message);
    }
  }
  // Inline jobs publish summaries only. Keep the result and its full event
  // log out of the DOM until a user explicitly opens a result or board.
  if (atlas && canvasControl && !request && !board) return null;
  return createPortal(
    <>
      <dialog
        className="studio-root"
        ref={ref}
        aria-label="Donna’s agent panel"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div className="ds-top">
          <Face i={6} size={42} />
          <div>
            <small>{request?.device ? 'ON THIS DEVICE' : 'OPERATIONS'}</small>
            <b>Donna’s agent panel</b>
          </div>
          <button
            onClick={close}
            aria-label={atlas ? 'Back to canvas' : 'Back to office'}
          >
            <X />
          </button>
        </div>
        <div className="ds-nav">
          {[
            ['Brief', SquarePen],
            ['Run', Network],
            ['History', History],
          ].map(([t, Icon]) => (
            <button
              key={t}
              aria-pressed={t === tab}
              disabled={atlas && opening}
              onClick={() => {
                show(t);
                say('');
              }}
            >
              <Icon />
              {t}
              {t === 'Run' && busy ? ' •' : ''}
            </button>
          ))}
          <span>
            <Timer /> 2:00 / turn
          </span>
        </div>
        <div className="ds-body" key={tab}>
          {notice && <p role="alert">{notice}</p>}
          {tab === 'Brief' && (
            <>
              <div className="ds-cols">
                <div>
                  <h3>What should we deliver?</h3>
                  <textarea
                    autoFocus
                    aria-label="Team brief"
                    value={brief}
                    maxLength={4000}
                    placeholder="Write a release checklist with owners, risks and rollback steps…"
                    onChange={(e) => write(e.target.value)}
                  />
                  <div className="ds-samples">
                    {[
                      [5, 'Launch plan'],
                      [1, 'QA cases'],
                      [2, 'Design brief'],
                    ].map(([i, t]) => (
                      <button key={i} onClick={() => write(examples[i])}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="ds-config">
                    <label>
                      Phases
                      <select
                        value={phases}
                        onChange={(e) => phase(+e.target.value)}
                      >
                        {options(12)}
                      </select>
                    </label>
                    <label>
                      Rounds / phase
                      <select
                        value={rounds}
                        onChange={(e) => round(+e.target.value)}
                      >
                        {options(5)}
                      </select>
                    </label>
                    <label>
                      File type
                      <input
                        aria-label="File type"
                        value={format}
                        onChange={(e) => ext(e.target.value)}
                        list="extensions"
                        maxLength={17}
                      />
                      <datalist id="extensions">
                        {[
                          'md',
                          'txt',
                          'csv',
                          'html',
                          'js',
                          'json',
                          'svg',
                          'py',
                          'sql',
                          'mmd',
                        ].map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </datalist>
                    </label>
                  </div>
                  <small>
                    {valid
                      ? 'Text files only. Review code before running it.'
                      : 'Use an extension of 1–16 letters or digits.'}
                  </small>
                  {phases > 1 && (
                    <details>
                      <summary>Set a goal for each phase</summary>
                      {Array.from({ length: phases }, (_, i) => (
                        <label key={i}>
                          Phase {i + 1}
                          <input
                            value={goals[i] || ''}
                            placeholder="Refine the previous draft"
                            maxLength={240}
                            onChange={(e) => {
                              const g = goals.slice();
                              g[i] = e.target.value;
                              plan(g);
                            }}
                          />
                        </label>
                      ))}
                    </details>
                  )}
                  <label className="ds-model">
                    AI engine
                    <select
                      value={model}
                      onChange={(e) => {
                        choose(e.target.value);
                        consent(false);
                      }}
                    >
                      {Object.keys(modes)
                        .filter(
                          (k) =>
                            k === 'device' ||
                            (!request?.device &&
                              ((k === 'local' && local) ||
                                available.includes(k))),
                        )
                        .map((k) => (
                          <option key={k} value={k}>
                            {modes[k]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <small>
                    {model === 'device'
                      ? 'First use downloads 491 MB from Hugging Face. Qwen runs here in your browser. Keep this tab open.'
                      : paid
                        ? 'Uses your Site’s provider account. Each turn can generate up to 512 tokens.'
                        : 'Runs on the office CPU. No provider charge.'}
                  </small>
                  {paid && (
                    <label className="ds-check">
                      <input
                        type="checkbox"
                        checked={approved}
                        onChange={(e) => consent(e.target.checked)}
                      />
                      Allow up to {turns} paid calls to {modes[model]},
                      including the brief, selected board notes and handoffs.
                    </label>
                  )}
                </div>
                <div>
                  <div className="ds-row">
                    <h3>Choose your team</h3>
                    <button
                      onClick={() =>
                        pick(team.length ? [] : ['daisy', 'arthur'])
                      }
                    >
                      {team.length ? 'Donna solo' : 'Add team'}
                    </button>
                  </div>
                  <small>
                    {team.length === 1
                      ? 'Choose one more specialist or use Donna solo.'
                      : '2–5 specialists per panel. Donna owns delivery.'}
                  </small>
                  <div className="ds-list">
                    {[...staff.slice(0, 5), 'donna'].map((id, i) => (
                      <div
                        className="ds-person"
                        key={id}
                        data-active={selected.includes(id)}
                      >
                        <button
                          aria-pressed={selected.includes(id)}
                          disabled={id === 'donna'}
                          onClick={() =>
                            pick(
                              team.includes(id)
                                ? team.filter((x) => x !== id)
                                : [...team, id],
                            )
                          }
                        >
                          <Face i={avatar(id)} size={39} />
                          <span>
                            {titles[id]}
                            <small>{directory[i][0]}</small>
                          </span>
                          {selected.includes(id) ? <Check /> : <Plus />}
                        </button>
                        <button
                          title={titles[id] + ' whiteboard'}
                          aria-label={titles[id] + ' whiteboard'}
                          onClick={() => openBoard(id)}
                        >
                          <PanelsTopLeft />
                        </button>
                      </div>
                    ))}
                  </div>
                  <label className="ds-check">
                    <input
                      type="checkbox"
                      checked={useBoards}
                      onChange={(e) => toggleBoards(e.target.checked)}
                    />{' '}
                    Include each agent’s device board notes
                  </label>
                </div>
              </div>
              <div className="ds-foot">
                <div>
                  <strong>
                    {turns} {turns === 1 ? 'turn' : 'turns'} ·{' '}
                    {paid ? 'parallel panel' : 'one at a time'}
                  </strong>
                  <small>Up to 2 minutes per agent, per round</small>
                </div>
                {busy ? (
                  <button className="go" onClick={() => show('Run')}>
                    View live run <ArrowRight />
                  </button>
                ) : (
                  <button
                    className="go"
                    disabled={
                      !manager ||
                      (atlas && projectId === null) ||
                      !brief.trim() ||
                      team.length === 1 ||
                      !valid ||
                      (paid && !approved)
                    }
                    onClick={launch}
                  >
                    <Play />
                    {team.length ? 'Run panel' : 'Run Donna'}
                  </button>
                )}
              </div>
            </>
          )}
          {tab === 'History' && (
            <>
              <h3>Run history</h3>
              <p>
                Saved in this browser. Interrupted runs retain completed turns.
              </p>
              {!records.length && <p>No saved runs yet.</p>}
              {records.map((r) => (
                <div className="ds-record" key={r.id}>
                  <button
                    disabled={busy}
                    onClick={() => {
                      editing(false);
                      setRun(savedRun(r));
                      more(false);
                      show('Run');
                    }}
                  >
                    <span>
                      {r.brief.slice(0, 85)}
                      <small>
                        {new Date(r.time).toLocaleString()} · {r.status}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                  <button
                    disabled={busy}
                    aria-label="Delete saved run"
                    onClick={async () => {
                      if (confirm('Delete this run from this browser?')) {
                        await history('delete', r.id);
                        if (run?.id === r.id) {
                          setRun(null);
                          if (!atlas) update(null);
                        }
                        if (atlas)
                          setSummaries((rows) =>
                            rows.filter((row) => row.id !== r.id),
                          );
                        refresh((n) => n + 1);
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 'Run' &&
            (atlas && opening ? (
              <p role="status">Opening saved result…</p>
            ) : !run || !visibleHere(run) ? (
              <p>No run selected. Start with a brief or open your history.</p>
            ) : (
              <>
                <div className="ds-row">
                  <h3>{modes[run.model]}</h3>
                  <Status run={run} />
                </div>
                <p className="ds-brief">{run.brief}</p>
                {run.status === 'Preparing' && <p role="status">{progress}</p>}
                {last && (
                  <div className="ds-phase">
                    Phase {last.phase} of {run.phases} · Round {last.round} of{' '}
                    {run.rounds} · {last.kind}
                    {run.phaseGoals?.[last.phase - 1]
                      ? ' — ' + run.phaseGoals[last.phase - 1]
                      : ''}
                  </div>
                )}
                <Flow
                  agents={run.agents}
                  events={run.events}
                  Face={Face}
                  openBoard={openBoard}
                />
                {busy && (
                  <div className="ds-row">
                    <small>
                      {atlas
                        ? 'Keep this tab open. You can return to the task canvas while the team works.'
                        : 'Keep this tab open. You can walk while the team works.'}
                    </small>
                    <button onClick={() => controller.current?.abort()}>
                      <CircleStop /> Stop
                    </button>
                  </div>
                )}
                {run.error && <p role="alert">{run.error}</p>}
                {run.text && (
                  <>
                    <div className="ds-row">
                      <h3>delivery.{run.format}</h3>
                      <button onClick={() => pin('donna', run.text)}>
                        Pin to Donna’s board
                      </button>
                    </div>
                    {checks.length > 0 && (
                      <p role="alert">Review before use. {checks.join(' ')}</p>
                    )}
                    {edit ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const text = e.currentTarget.elements.delivery.value;
                          if (!text.trim()) return;
                          const r = {
                            ...run,
                            status: 'Edited',
                            text,
                            ...(atlas ? { updated: Date.now() } : {}),
                          };
                          publish(r);
                          setRun(r);
                          save(r);
                          editing(false);
                        }}
                      >
                        <textarea
                          name="delivery"
                          aria-label="Edit file"
                          defaultValue={run.text}
                          maxLength={32768}
                          required
                        />
                        <button>Save edits</button>{' '}
                        <button type="button" onClick={() => editing(false)}>
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <pre>{run.text}</pre>
                        <button onClick={() => editing(true)}>
                          <SquarePen /> Edit file
                        </button>
                      </>
                    )}
                    <label className="ds-check">
                      <input
                        type="checkbox"
                        checked={include}
                        onChange={(e) => more(e.target.checked)}
                      />{' '}
                      Include handoffs in ZIP and Git export
                    </label>
                    {!edit && (
                      <div className="ds-tools">
                        <button className="go" onClick={() => download(files)}>
                          <Download />
                          Download
                        </button>
                        <button onClick={() => download(files, true)}>
                          <FileArchive />
                          ZIP
                        </button>
                        <Publish
                          files={files}
                          headers={headers}
                          local={!__PORTABLE__}
                        />
                      </div>
                    )}
                  </>
                )}
                {!busy && (
                  <button onClick={() => beginAgain(run)}>
                    <SquarePen /> Edit and rerun
                  </button>
                )}
                {run.events
                  .filter((e) => e.type === 'complete')
                  .reverse()
                  .map((e) => (
                    <details key={e.turn}>
                      <summary>
                        {titles[e.employee]} · Phase {e.phase} / Round {e.round}{' '}
                        · {e.kind} · {(e.durationMs / 1000).toFixed(1)}s
                      </summary>
                      <pre>{e.text}</pre>
                      <button onClick={() => pin(e.employee, e.text)}>
                        Pin to {titles[e.employee]}’s board
                      </button>
                    </details>
                  ))}
              </>
            ))}
        </div>
      </dialog>
      {board && <Board employee={board} onClose={() => openBoard(null)} />}
    </>,
    document.body,
  );
}
