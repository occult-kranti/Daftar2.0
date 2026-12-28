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
} from './layout.js';
import { Task, activeJob, person, team, describe } from './Activity.jsx';
import { Donna } from './Donna.jsx';
import { resolveJob, resolveProject, resolveNote } from './commands.js';
import './atlas.css';
import './activity.css';
import './donna.css';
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
  deviceControl,
  bridge,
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
  async function storeNote(
    item,
    remove = false,
    drag = false,
    byDonna = false,
  ) {
    if (writing.current || !ready) {
      if (byDonna) throw Error('Wait for the current save and try again.');
      return;
    }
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
      if (byDonna) throw e;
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
  const donna = useRef(),
    [expanded, expand] = useState(null),
    [tracking, track] = useState(null);
  const follow = jobs.find((j) => jobKey(j) === tracking);
  const focusCard = (point, detail = false) => {
    if (!point) return;
    const cam = camera.current;
    const max = Math.min(1, (root.current.clientWidth - 24) / width);
    const k = cam.getZoom();
    if (k < max * 0.8 || k > max * 1.2) cam.zoomBy(max / k);
    const offset = detail ? 78 : root.current.clientHeight < 760 ? 46 : 24;
    cam.center(point.x + width / 2, point.y + height / 2 + offset);
  };
  function openCard(job) {
    const id = jobKey(job),
      next = expanded === id ? null : id;
    expand(next);
    if (next) {
      donna.current?.hide();
      focusCard(spots[id], true);
    }
  }
  useLayoutEffect(() => {
    if (!follow || !spots[tracking]) return;
    focusCard(spots[tracking], expanded === tracking);
  }, [
    tracking,
    follow?.cursor,
    follow?.state,
    spots[tracking]?.x,
    spots[tracking]?.y,
  ]);
  function browse() {
    if (!jobs.length) {
      camera.current.fit();
      return;
    }
    const i = jobs.findIndex((j) => jobKey(j) === tracking);
    const job = jobs[(i + 1) % jobs.length];
    expand(null);
    track(jobKey(job));
    focusCard(spots[jobKey(job)]);
  }
  async function dispatch(spec) {
    if (!ready) throw Error('The project is still connecting.');
    const isDevice = spec.provider === 'device';
    const id = isDevice
      ? deviceControl.current.start(spec)
      : (await api('queue', { ...spec, projectId: pid })).id;
    expand(null);
    track((isDevice ? 'device:' : 'job:') + id);
    if (!isDevice) bridge.current.refresh().catch(() => {});
    return isDevice
      ? 'Started on this device. Keep this tab open.'
      : 'Queued for this project. I’ll follow the task here.';
  }
  function pointFor(n) {
    return { x: n.x, y: n.y };
  }
  async function control(cmd) {
    const { type, target = '', dx, dy } = cmd,
      cam = camera.current;
    const noteRows = notes || [],
      pending = jobs.filter(activeJob);
    const pickJob = () =>
      target ? resolveJob(jobs, target) : follow || pending[0] || jobs[0];
    const pickNote = () =>
      target
        ? resolveNote(noteRows, target)
        : noteRows.length === 1
          ? noteRows[0]
          : null;
    const missing = 'Specify a unique title or task number, for example #1.';
    const found = (job) => {
      if (!job)
        throw Error(jobs.length ? missing : 'No tasks on this canvas yet.');
      return job;
    };
    if (
      ['pan', 'zoom', 'zoomTo', 'fit', 'move', 'center', 'arrange'].includes(
        type,
      )
    ) {
      track(null);
      expand(null);
    }
    if (type === 'pan') {
      cam.pan(dx, dy);
      return (
        'Moved ' +
        (dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up') +
        ' ' +
        Math.abs(dx || dy) +
        ' pixels.'
      );
    }
    if (type === 'zoom' || type === 'zoomTo') {
      cam.zoomBy(cmd.factor ?? cmd.scale / cam.getZoom());
      return 'Zoom ' + Math.round(cam.getZoom() * 100) + '%.';
    }
    if (type === 'fit') {
      cam.fit();
      return 'Fitted the canvas.';
    }
    if (type === 'arrange') {
      const next = arrange(
        jobs,
        noteRows,
        {},
        cam.point(),
        root.current.clientWidth < 600,
      );
      place(next);
      requestAnimationFrame(() => camera.current?.fit());
      return 'Arranged ' + jobs.length + ' tasks around your notes.';
    }
    if (type === 'unfollow') {
      track(null);
      return 'Stopped following.';
    }
    if (type === 'note') {
      const spot = freeSlots(
        [...noteRows, ...Object.values(spots)],
        cam.point(),
        root.current.clientWidth < 600,
      )();
      await storeNote({ ...spot, text: cmd.text }, false, false, true);
      return 'Added the note to your canvas.';
    }
    if (type === 'clear') {
      if (cmd.resolve) {
        const note = pickNote();
        if (!note) throw Error('Which note? Use its text or number.');
        return { note };
      }
      if (!cmd.approved) throw Error('Confirm before deleting.');
      await storeNote({ ...cmd.note, old: cmd.note }, true, false, true);
      return 'Deleted the selected note.';
    }
    if (type === 'move' || type === 'center') {
      const n =
        cmd.kind === 'note' || /^note\s/i.test(target)
          ? resolveNote(noteRows, target.replace(/^note\s+/i, ''))
          : null;
      const j = n
        ? null
        : cmd.kind === 'note'
          ? null
          : resolveJob(jobs, target.replace(/^(task|swarm|job|run)\s+/i, ''));
      const note = n || (!j && type === 'center' && pickNote());
      if (!j && !note) throw Error('Choose a unique card by title or number.');
      const point = pointFor(note || spots[jobKey(j)]);
      if (type === 'move') {
        point.x += dx;
        point.y += dy;
        if (note)
          await storeNote(
            { ...point, old: note, text: note.text.slice(prefix.length) },
            false,
            true,
            true,
          );
        else place({ ...spots, [jobKey(j)]: point });
      }
      focusCard(point);
      return (
        (type === 'move' ? 'Moved ' : 'Centered on ') +
        (j ? j.brief : note.text.slice(prefix.length)).slice(0, 100) +
        '.'
      );
    }
    if (type === 'project' || type === 'createProject') {
      if (!pid) throw Error('Sign in to manage projects.');
      if (type === 'createProject') {
        if (!cmd.approved) throw Error('Confirm before creating a project.');
        const company = workspace.catalog.find((p) => p.projectId === pid).id;
        const added = await api('project', {
          company,
          name: cmd.name,
          projectId: pid,
        });
        bridge.current.switchTo(added.projectId);
        return 'Created ' + cmd.name + '.';
      }
      const project = resolveProject(workspace.catalog, target);
      if (!project)
        throw Error(
          'Choose one project from ' +
            workspace.catalog.map((p) => p.title).join(', ') +
            '.',
        );
      bridge.current.switchTo(project.projectId);
      return 'Switched to ' + project.title + '.';
    }
    if (type === 'stop' || type === 'retry') {
      if (cmd.resolve) {
        const job = found(
          target ? pickJob() : jobs.length === 1 ? jobs[0] : null,
        );
        if (type === 'retry' && job.device)
          throw Error('Start a new device run with this brief.');
        return { job };
      }
      if (!cmd.approved || !cmd.job)
        throw Error('Confirm the selected task first.');
      const job = cmd.job;
      if (job.device) {
        if (type !== 'stop' || !deviceControl.current.stop(job.id))
          throw Error('That task is no longer running on this device.');
      } else {
        await api(type === 'stop' ? 'cancel' : 'resume', {
          id: job.id,
          projectId: pid,
          confirm: true,
        });
        bridge.current.refresh().catch(() => {});
      }
      return type === 'stop' ? 'Stop requested.' : 'Resumed this task.';
    }
    if (type === 'follow') {
      const j = found(pickJob());
      track(jobKey(j));
      expand(null);
      focusCard(spots[jobKey(j)]);
      return (
        'Following ' + j.brief + '. Pan or say “Stop following” to release.'
      );
    }
    if (type === 'show' || type === 'status') {
      const rows = target ? [found(pickJob())] : jobs;
      if (cmd.view === 'branch') {
        const branches = rows.filter((j) => j.git);
        if (branches.length) {
          focusCard(spots[jobKey(branches[0])]);
          return branches
            .slice(0, 8)
            .map(
              ({ git: g }) =>
                g.repo +
                ' · ' +
                g.branch +
                ' · ' +
                g.status +
                ' ' +
                g.commit?.slice(0, 8),
            )
            .join('\n');
        }
        if (target) return 'This task has no Git branch.';
        if (api && workspace?.git) {
          const head = await api('commits', { projectId: pid });
          return (
            head.repo +
            ' / ' +
            head.branch +
            '\n' +
            head.commits
              .slice(0, 3)
              .map((c) => c.sha.slice(0, 7) + ' ' + c.message)
              .join('\n')
          );
        }
        return 'No Git branches for this project yet. Sign in and connect a repository to publish an approved task.';
      }
      if (!rows.length)
        return 'No tasks yet. Say “Start a swarm to…” followed by your brief.';
      const selected = target ? rows[0] : follow || pending[0] || rows[0];
      if (cmd.view === 'handoffs') {
        focusCard(spots[jobKey(selected)]);
        const trail = selected.activity?.handoffs || [];
        return trail.length
          ? trail.map((h) => person(h.employee) + ' · ' + h.summary).join('\n')
          : 'No handoffs have been saved for this task yet.';
      }
      if (target) focusCard(spots[jobKey(selected)]);
      else if (cmd.view === 'swarms') cam.fit();
      return rows
        .slice(0, 6)
        .map(
          (j) =>
            '#' +
            (jobs.indexOf(j) + 1) +
            ' ' +
            j.brief.slice(0, 60) +
            ' · ' +
            describe(j) +
            (cmd.view === 'swarms'
              ? ' · ' + team(j).map(person).join(' → ')
              : ''),
        )
        .join('\n');
    }
    throw Error('Try “help” for a list of actions.');
  }

  callbacks.current = {
    onBlank: newNote,
    onNavigate: () => track(null),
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
      if (['f', '0', '+', '=', '-'].includes(e.key.toLowerCase())) track(null);
      switch (e.key.toLowerCase()) {
        case 'escape':
          menu.current.open = false;
          expand(null);
          track(null);
          donna.current?.hide();
          break;
        case 'n':
          newNote();
          break;
        case '/':
          donna.current.focus();
          break;
        case 't':
          donna.current.start();
          break;
        case 'r':
          browse();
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
    [History, 'Run history', 'Runs'],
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
              Ask Donna to start a swarm or add a note
            </span>
          )}
          {jobs.map(
            (job, index) =>
              spots[jobKey(job)] && (
                <Task
                  key={jobKey(job)}
                  job={job}
                  point={spots[jobKey(job)]}
                  pid={pid}
                  api={api}
                  disconnected={workspace?.disconnected}
                  index={index + 1}
                  expanded={expanded === jobKey(job)}
                  toggle={() => openCard(job)}
                  following={tracking === jobKey(job)}
                  follow={() => {
                    if (tracking === jobKey(job)) track(null);
                    else {
                      track(jobKey(job));
                      focusCard(spots[jobKey(job)]);
                    }
                  }}
                  control={(type, job) => donna.current.action(type, job)}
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
          onClick={() => donna.current.start()}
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
        <button title="Runs (R)" onClick={browse}>
          <History />
          Runs
        </button>
      </nav>
      {workspace?.disconnected && (
        <button
          className="ac-offline"
          onClick={() => bridge.current.refresh().catch(() => {})}
        >
          Connection lost · Retry
        </button>
      )}
      <Donna
        handle={donna}
        api={api}
        pid={pid}
        workspace={workspace}
        busy={busy}
        run={dispatch}
        control={control}
        open={open}
        covered={covered || !!draft}
        followed={follow ? jobs.indexOf(follow) + 1 : 0}
        unfollow={() => track(null)}
      />
      <div className="ac-bar ac-zoom" onClickCapture={() => track(null)}>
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
            donna.current.start(text);
          }}
        />
      )}
    </main>
  );
}

function Atlas() {
  const bridge = useRef(),
    deviceControl = useRef();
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
        deviceControl={deviceControl}
        bridge={bridge}
        busy={busy}
        covered={!!(studio || request)}
        historyReady={!!device?.historyReady}
      />
      {hasDirector && (
        <Director
          canvasBridge={bridge}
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
        canvasControl={deviceControl}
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
