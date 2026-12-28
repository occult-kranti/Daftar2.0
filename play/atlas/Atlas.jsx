import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  Plus,
  Minus,
  Maximize,
  StickyNote,
  MessageCircle,
  History,
  ChevronDown,
  X,
  Trash2,
  ArrowUpRight,
  Menu,
  Settings2,
  PanelsTopLeft,
  FileInput,
  Folder,
  Grid2X2,
  Check,
  ArrowRight,
} from 'lucide-react';
import { Director, hasDirector } from '../director/Director.jsx';
import { directorRequest } from '../director/client.js';
import { amend, getNotes } from '../director/notes.js';
import { watchBoard } from '../studio/board.js';
import { Studio } from '../studio/Studio.jsx';
import { headers } from '../sync/client.js';
import { changeTheme } from '../themes.js';
import { mountCanvas } from './camera.js';
import {
  arrange,
  positions,
  jobKey,
  freeSlots,
  width,
  height,
  progress,
} from './layout.js';
import './atlas.css';
import './atlas-panels.css';

const guest = !!document.querySelector('meta[name="daftar-guest"]');
const api = hasDirector
  ? (op, params) => directorRequest(headers, op, params)
  : null;
const prefix = '[Atlas] ';
const notesOf = (board) =>
  board.items.filter((n) => n.kind === 'note' && n.text.startsWith(prefix));
const url = '/signin-with-chatgpt?returnTo=%2F%3Ftheme%3Datlas';
const linked = () =>
  hasDirector && /^#run=[0-9a-f-]{36}$/.test(location.hash)
    ? { tab: 'Runs', linkedRun: location.hash.slice(5) }
    : null;
function Face({ i = 6, size = 36 }) {
  return (
    <span
      className="at-initial"
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      {'DAHINMD'[i]}
    </span>
  );
}

function Task({ job, point, onOpen }) {
  const { label, cursor, total, percent } = progress(job);
  const reason =
    ['blocked', 'review', 'failed'].includes(job.state) && job.issue;
  return (
    <button
      className="ac-card ac-task"
      data-state={job.state}
      data-card={jobKey(job)}
      style={{ left: point.x, top: point.y }}
      onClick={onOpen}
    >
      <span className="ac-line">
        <span className="ac-state">{label}</span>
        <small>{job.device ? 'Device' : job.provider}</small>
      </span>
      <b>{job.brief || 'Untitled task'}</b>
      <span className="ac-line ac-meta">
        <span>
          {reason ||
            (job.state === 'done'
              ? 'Open result'
              : total
                ? cursor + ' / ' + total + ' turns'
                : 'Open task')}
        </span>
        <ArrowUpRight />
      </span>
      {total > 0 && job.state !== 'done' && (
        <progress aria-label="Task progress" value={percent} max={100} />
      )}
    </button>
  );
}
function Editor({ draft, change, save, close, saving, issue, assign }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  const ready = !!draft.text.trim() && !saving;
  return (
    <dialog
      className="ac-editor"
      aria-label="Edit canvas note"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="ac-line">
          <b>Note</b>
          <button
            type="button"
            aria-label="Close note"
            disabled={saving}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <textarea
          aria-label="Note text"
          placeholder="Write a note…"
          value={draft.text}
          maxLength={4000}
          disabled={saving}
          autoFocus
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && ready) save();
          }}
          onChange={(e) => change({ ...draft, text: e.target.value })}
        />
        {issue && <div role="alert">{issue}</div>}
        <div className="ac-line">
          {draft.old && (
            <button
              type="button"
              disabled={saving}
              aria-label="Delete note"
              onClick={() => save(true)}
            >
              <Trash2 />
            </button>
          )}
          <button
            type="button"
            disabled={!ready}
            onClick={() => assign(draft.text.trim())}
          >
            Use as task <ArrowRight />
          </button>
          <button className="ac-primary" type="submit" disabled={!ready}>
            <Check />
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Canvas({
  pid,
  workspace,
  jobs,
  open,
  openResult,
  busy,
  covered,
  historyReady,
}) {
  const root = useRef(),
    world = useRef(),
    camera = useRef(),
    zoomLabel = useRef(),
    callbacks = useRef(),
    menu = useRef();
  const [notes, setNotes] = useState(null),
    [draft, edit] = useState(null),
    [saving, wait] = useState(false),
    [error, warn] = useState('');
  const scope = 'daftar.canvas.v1.' + (pid || 'device');
  const saved = useRef(null),
    started = useRef(false),
    revision = useRef(0),
    writing = useRef(false);
  const [spots, move] = useState(() => positions(scope));
  if (!saved.current) saved.current = spots;
  const ready = !hasDirector || !!pid;
  const reload = useCallback(async () => {
    if (!ready || writing.current) return;
    const rev = ++revision.current;
    try {
      const next = api
        ? (await api('pins', { projectId: pid })).pins
        : notesOf((await getNotes(null, pid)).board);
      if (rev === revision.current) {
        setNotes(next);
        warn('');
      }
    } catch (e) {
      if (rev === revision.current) {
        setNotes((items) => items || []);
        warn(e.message);
      }
    }
  }, [pid, ready]);
  useEffect(() => {
    if (!covered) reload();
    if (!api) return watchBoard('donna', reload);
    const visible = () => {
      if (!document.hidden && !covered) reload();
    };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [covered, reload, workspace?.done]);
  function place(next) {
    saved.current = next;
    move(next);
    try {
      localStorage.setItem(scope, JSON.stringify(next));
    } catch {
      warn('Task positions could not be saved on this device.');
    }
  }
  const keys = jobs.map(jobKey).join('|');
  useLayoutEffect(() => {
    if (!notes || !ready || !historyReady) return;
    const next = arrange(
      jobs,
      notes,
      saved.current,
      camera.current.point(),
      root.current.clientWidth < 600,
    );
    const added = Object.keys(next).find((id) => !saved.current[id]);
    if (added || Object.keys(saved.current).length !== jobs.length) place(next);
    if (added && started.current)
      camera.current.center(
        next[added].x + width / 2,
        next[added].y + height / 2,
      );
  }, [keys, notes, ready, historyReady]);
  useLayoutEffect(() => {
    if (
      !historyReady ||
      !notes ||
      started.current ||
      jobs.some((j) => !spots[jobKey(j)])
    )
      return;
    if (notes.length || jobs.length) {
      camera.current.fit();
      // With a big project keep the latest work readable. F still gives an overview.
      if (parseInt(zoomLabel.current.textContent) < 75) {
        const focus = jobs.length ? spots[jobKey(jobs[0])] : notes.at(-1);
        camera.current.resetZoom();
        camera.current.center(focus.x + width / 2, focus.y + height / 2);
      }
      started.current = true;
    }
  }, [notes, spots, keys, historyReady]);

  function newNote(point) {
    if (!ready || saving || draft) return;
    const at = freeSlots(
      [...(notes || []), ...Object.values(spots)],
      point || camera.current.point(),
      root.current.clientWidth < 600,
    )();
    edit({ ...at, text: '' });
  }
  async function storeNote(item, remove = false, drag = false) {
    if (writing.current || !ready) return;
    writing.current = true;
    wait(true);
    warn('');
    revision.current++;
    const { x, y, text, old } = item;
    if (drag)
      setNotes((rows) =>
        rows.map((row) => (row === old ? { ...row, x, y } : row)),
      );
    try {
      const board = await amend(
        api,
        pid,
        remove
          ? []
          : [{ x, y, text: prefix + text.trim(), color: old?.color || 0 }],
        old,
      );
      const next = notesOf(board);
      setNotes(next);
      edit(null);
      if (!drag && !old) camera.current.center(x + width / 2, y + height / 2);
    } catch (e) {
      if (drag)
        setNotes((rows) =>
          rows.map((row) =>
            row.x === x && row.y === y && row.text === old.text ? old : row,
          ),
        );
      warn(e.message);
    } finally {
      writing.current = false;
      wait(false);
    }
  }
  function onMove(id, { x, y }) {
    x = Math.round(x);
    y = Math.round(y);
    if (id.startsWith('note:')) {
      const old = notes[Number(id.slice(5))];
      if (old)
        storeNote(
          { old, x, y, text: old.text.slice(prefix.length) },
          false,
          true,
        );
    } else place({ ...spots, [id]: { x, y } });
  }
  callbacks.current = {
    onBlank: newNote,
    onMove,
    onZoom(z) {
      zoomLabel.current.textContent = Math.round(z * 100) + '%';
    },
  };
  useLayoutEffect(
    () => mountCanvas(root.current, world.current, callbacks, camera),
    [],
  );
  useEffect(() => {
    function key(e) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        e.defaultPrevented ||
        e.target.closest?.('textarea,input,select,[contenteditable]') ||
        document.querySelector('dialog[open]')
      )
        return;
      switch (e.key.toLowerCase()) {
        case 'escape':
          menu.current.open = false;
          break;
        case 'n':
          newNote();
          break;
        case 't':
          open('Assign');
          break;
        case 'r':
          open('Runs');
          break;
        case 'f':
          camera.current.fit();
          break;
        case '0':
          camera.current.resetZoom();
          break;
        case '+':
        case '=':
          camera.current.zoomBy(1.25);
          break;
        case '-':
          camera.current.zoomBy(0.8);
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    function outside(e) {
      if (!menu.current?.contains(e.target)) menu.current.open = false;
    }
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', outside);
    };
  });
  const links = [
    ...(hasDirector
      ? [
          [Folder, 'Projects', 'Projects'],
          [FileInput, 'Import chats', 'Import'],
        ]
      : []),
    [PanelsTopLeft, 'Whiteboards', 'Boards'],
    ...(workspace?.account
      ? [[Settings2, 'Account and connections', 'Account']]
      : []),
  ];
  const empty = notes && notes.length === 0 && !jobs.length;
  return (
    <main className="ac" aria-label="Task canvas">
      <section className="ac-canvas" ref={root} aria-label="Infinite canvas">
        <div
          ref={world}
          className="ac-world"
          style={{ '--cw': width + 'px', '--ch': height + 'px' }}
        >
          {empty && (
            <span className="ac-guide">
              Drag to pan · Scroll to zoom · Double-click to add a note
            </span>
          )}
          {jobs.map(
            (job) =>
              spots[jobKey(job)] && (
                <Task
                  key={jobKey(job)}
                  job={job}
                  point={spots[jobKey(job)]}
                  onOpen={() => openResult(job)}
                />
              ),
          )}
          {notes?.map((note, i) => (
            <button
              className="ac-card ac-note"
              key={'note:' + i}
              data-card={'note:' + i}
              data-no-drag={saving ? '' : undefined}
              style={{ left: note.x, top: note.y }}
              disabled={saving}
              onClick={() =>
                edit({
                  ...note,
                  old: note,
                  text: note.text.slice(prefix.length),
                })
              }
            >
              <span>{note.text.slice(prefix.length)}</span>
            </button>
          ))}
        </div>
      </section>
      <details className="ac-menu" ref={menu}>
        <summary aria-label="Canvas menu" className="ac-bar">
          <Menu />
          <b>Daftar</b>
          <span>
            {hasDirector ? workspace?.title || 'Connecting…' : 'On this device'}
          </span>
          <ChevronDown />
        </summary>
        <div
          className="ac-bar"
          onClick={() => {
            menu.current.open = false;
          }}
        >
          {links.map(([Icon, label, tab]) => (
            <button key={tab} onClick={() => open(tab)}>
              <Icon />
              {label}
            </button>
          ))}
          <button onClick={() => changeTheme('classic', busy)}>
            <Grid2X2 />
            Switch to Classic
          </button>
          {guest && (
            <a href="/privacy" target="_blank" rel="noreferrer">
              Privacy <ArrowUpRight />
            </a>
          )}
        </div>
      </details>
      {guest && (
        <a className="ac-bar ac-sign" href={url} target="_top">
          Sign in <ArrowUpRight />
        </a>
      )}
      <nav className="ac-bar ac-tools" aria-label="Canvas tools">
        <button
          className="ac-primary"
          title="New task (T)"
          onClick={() => open('Assign')}
        >
          <Plus />
          New task
        </button>
        <button
          disabled={!ready || saving}
          title="Note (N)"
          onClick={() => newNote()}
        >
          <StickyNote />
          Note
        </button>
        <button title="Runs (R)" onClick={() => open('Runs')}>
          <History />
          Runs
        </button>
        {hasDirector && (
          <button aria-label="Talk to Donna" onClick={() => open('Chat')}>
            <MessageCircle />
            <span>Donna</span>
          </button>
        )}
      </nav>
      <div className="ac-bar ac-zoom">
        <button
          aria-label="Zoom out"
          onClick={() => camera.current.zoomBy(0.8)}
        >
          <Minus />
        </button>
        <button
          ref={zoomLabel}
          aria-label="Reset zoom"
          onClick={() => camera.current.resetZoom()}
        >
          100%
        </button>
        <button
          aria-label="Zoom in"
          onClick={() => camera.current.zoomBy(1.25)}
        >
          <Plus />
        </button>
        <button
          aria-label="Fit canvas"
          title="Fit canvas (F)"
          onClick={() => camera.current.fit()}
        >
          <Maximize />
        </button>
      </div>
      {error && !draft && (
        <div role="alert" className="ac-bar ac-error">
          {error}
          <button onClick={reload}>Refresh</button>
        </div>
      )}
      {draft && (
        <Editor
          draft={draft}
          change={edit}
          close={() => edit(null)}
          save={(remove) => storeNote(draft, remove)}
          saving={saving}
          issue={error}
          assign={(text) => {
            edit(null);
            open('Assign', { prefill: text });
          }}
        />
      )}
    </main>
  );
}

function Atlas() {
  const [workspace, update] = useState(null),
    [request, desk] = useState(linked),
    [studio, panel] = useState(null),
    [device, live] = useState(null);
  const pid = workspace?.projectId;
  const busy = ['Running', 'Preparing'].includes(device?.status);
  const jobs = [
    ...(workspace?.runs || []),
    ...(device?.runs || []).filter((j) => j.project === (pid || null)),
  ];
  function open(tab, args = {}) {
    // Without a project provider, a background assignment can only compile
    // a fixed report. Take custom briefs straight to device execution.
    if (tab === 'Assign' && workspace?.providers?.length === 0) {
      panel({ device: true, tab: 'Brief', ...args });
    } else if (hasDirector) desk({ tab, ...args });
    else if (tab === 'Boards') panel({ board: 'donna' });
    else
      panel({
        device: true,
        tab: tab === 'Runs' ? 'History' : 'Brief',
        ...args,
      });
  }
  function openResult(job) {
    const args = { linkedRun: job.id };
    if (job.device) panel({ ...args, device: true, tab: 'Run' });
    else desk({ ...args, tab: 'Runs' });
  }
  useEffect(() => {
    function follow() {
      const r = linked();
      if (r) desk(r);
    }
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  return (
    <>
      <Canvas
        key={pid || 'device'}
        pid={pid}
        workspace={workspace}
        jobs={jobs}
        open={open}
        openResult={openResult}
        busy={busy}
        covered={!!(studio || request)}
        historyReady={!!device?.historyReady}
      />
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
        projectId={hasDirector ? (pid ?? null) : undefined}
        manager
        close={() => panel(null)}
        update={live}
      />
    </>
  );
}
document.body.dataset.office = 'atlas';
document.title = 'Daftar · Task canvas';
document.querySelector('#map')?.remove();
const root = document.querySelector('#ui');
root.id = 'atlas-root';
createRoot(root).render(<Atlas />);
