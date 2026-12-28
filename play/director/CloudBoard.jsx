import React, { useEffect, useRef, useState, useReducer } from 'react';
import { createPortal } from 'react-dom';
import { Board } from '../studio/Board.jsx';
import { blank, parseBoard, readBoard } from '../studio/board.js';
import './CloudBoard.css';

// Mirror the server's cloud limit without importing the worker bundle.
function validate(board) {
  const raw = JSON.stringify(board);
  if (new TextEncoder().encode(raw).length >= 800000)
    throw Error(
      'Cloud boards must be under 800 KB. Export a copy or remove items.',
    );
  return parseBoard(raw);
}
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function parseRemote(data) {
  if (!Number.isSafeInteger(data?.version) || data.version < 0)
    throw Error('Invalid board revision.');
  return {
    version: data.version,
    board: data.board === null ? blank() : validate(data.board),
  };
}

// A worker may append cards while the manager is drawing. Never infer a
// merge across altered or reordered existing items, which have no stable IDs.
function additions(base, remote) {
  const n = base.items.length;
  return remote.items.length > n && equal(base.items, remote.items.slice(0, n))
    ? remote.items.slice(n)
    : null;
}

function copyBeside(existing, imported) {
  if (!existing.length) return imported;
  let right = -Infinity,
    left = Infinity;
  for (const item of existing) {
    if (item.kind === 'note') right = Math.max(right, item.x + 224);
    else for (const [x] of item.points) right = Math.max(right, x);
  }
  for (const item of imported) {
    if (item.kind === 'note') left = Math.min(left, item.x);
    else for (const [x] of item.points) left = Math.min(left, x);
  }
  const offset = right + 32 - left;
  return imported.map((item) =>
    item.kind === 'note'
      ? { ...item, x: item.x + offset }
      : { ...item, points: item.points.map(([x, y]) => [x + offset, y]) },
  );
}

function Loading({ message, retry, close }) {
  const dialog = useRef();
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return createPortal(
    <dialog
      className="project-board-load"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <p role={message ? 'alert' : 'status'}>
        {message || 'Opening project board…'}
      </p>
      {message && (
        <button type="button" onClick={retry}>
          Try again
        </button>
      )}
      <button type="button" onClick={close}>
        Close
      </button>
    </dialog>,
    document.body,
  );
}

export function CloudBoard(props) {
  return (
    <ProjectBoard
      key={JSON.stringify([props.projectId, props.employee])}
      {...props}
    />
  );
}
function ProjectBoard({ projectId, employee, request, onClose }) {
  const latest = useRef();
  latest.current = { request, onClose };
  // Store the revision and its exact baseline together. A late response must
  // never certify edits performed after its request was sent.
  const sync = useRef({ generation: 0, epoch: 0 }).current;
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [attempt, retry] = useReducer((n) => n + 1, 0);
  const [question, ask] = useState(null);
  const [notice, say] = useState('');
  const dirty = () => sync.draft !== sync.base;
  async function call(action, extra) {
    let timer;
    try {
      return await Promise.race([
        latest.current.request(action, { projectId, employee, ...extra }),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(Error('Connection timed out.')),
            20000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  useEffect(() => {
    const session = ++sync.epoch;
    sync.loadError = '';
    refresh();
    call('board')
      .then(parseRemote)
      .then(({ version, board }) => {
        if (session !== sync.epoch) return;
        sync.version = version;
        sync.draft = sync.base = board;
        refresh();
      })
      .catch((err) => {
        if (session !== sync.epoch) return;
        sync.loadError = 'Board unavailable. ' + err.message;
        refresh();
      });
    const guard = (e) => {
      if (dirty() || sync.saving) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const inspect = () => {
      if (!document.hidden && sync.base && !sync.remote) checkLatest();
    };
    const interval = setInterval(inspect, 30000);
    window.addEventListener('focus', inspect);
    window.addEventListener('beforeunload', guard);
    return () => {
      ++sync.epoch;
      clearInterval(interval);
      clearTimeout(sync.timer);
      window.removeEventListener('focus', inspect);
      window.removeEventListener('beforeunload', guard);
    };
  }, [attempt]);

  async function checkLatest(manual = false) {
    if (sync.checking || sync.saving) return;
    const { epoch, version } = sync;
    sync.checking = true;
    if (manual) {
      say('Checking for changes…');
      refresh();
    }
    try {
      const remote = parseRemote(await call('board'));
      if (epoch !== sync.epoch || version !== sync.version || sync.saving)
        return;
      if (remote.version > version) {
        clearTimeout(sync.timer);
        // If a response was lost, a newer matching snapshot is the receipt.
        if (sync.lastAttempt && equal(sync.lastAttempt.board, remote.board)) {
          sync.base = sync.lastAttempt.draft;
          sync.version = remote.version;
          sync.lastAttempt = null;
          sync.failure = '';
          ask(null);
          if (dirty()) schedule();
          return;
        }
        remote.append = additions(validate(sync.base), remote.board);
        sync.remote = remote;
        sync.closing = false;
        say('');
      } else if (manual) say('No newer revision.');
    } catch {
      if (manual && epoch === sync.epoch) say('Could not check for changes.');
    } finally {
      if (epoch === sync.epoch) {
        sync.checking = false;
        refresh();
      }
    }
  }
  function schedule() {
    clearTimeout(sync.timer);
    if (!sync.remote && !sync.failure && !sync.saving)
      sync.timer = setTimeout(flush, 550);
  }
  function edit(board) {
    const prev = sync.draft;
    if (prev.items === board.items && equal(prev.view, board.view)) return;
    sync.draft = board;
    if (sync.remote) sync.remote.mergeError = '';
    sync.closing = false;
    say('');
    ask(null);
    schedule();
    refresh();
  }
  async function flush() {
    clearTimeout(sync.timer);
    if (sync.saving || sync.remote || !dirty()) return;
    const { epoch, draft, version } = sync;
    sync.saving = true;
    sync.failure = '';
    say('');
    refresh();
    try {
      sync.lastAttempt = null;
      const board = validate(draft);
      sync.lastAttempt = { board, draft };
      const result = await call('saveBoard', {
        board,
        version,
      });
      if (epoch !== sync.epoch) return;
      if (!Number.isSafeInteger(result?.version) || result.version <= version)
        throw Error('Missing save receipt.');
      sync.version = result.version;
      sync.lastAttempt = null;
      sync.base = draft;
    } catch (err) {
      if (epoch !== sync.epoch) return;
      sync.failure = err.message || 'Storage unavailable.';
      sync.closing = false;
    } finally {
      if (epoch === sync.epoch) {
        sync.saving = false;
        refresh();
        if (sync.failure) checkLatest();
        else if (dirty()) schedule();
        else if (sync.closing) latest.current.onClose();
      }
    }
  }
  function close() {
    if (!dirty() && !sync.saving) return latest.current.onClose();
    if (sync.failure || sync.remote) {
      ask('discard');
      return;
    }
    sync.closing = true;
    flush();
  }
  function reload(merge) {
    const { board, version } = sync.remote;
    const next = merge
      ? validate({
          ...sync.draft,
          items: [...sync.draft.items, ...sync.remote.append],
        })
      : board;
    sync.base = board;
    sync.draft = next;
    sync.version = version;
    sync.remote = null;
    sync.lastAttempt = null;
    sync.failure = '';
    sync.generation++;
    ask(null);
    say('');
    if (merge) schedule();
    refresh();
  }
  function inspectDevice() {
    try {
      const { items } = readBoard(employee);
      if (items.length) ask({ items });
      else say('No marks on this device board.');
    } catch {
      say('Unable to read the device board.');
    }
  }
  function toolbar({ download, importItems }) {
    const hasConflict = !!sync.remote,
      unsaved = dirty();
    const extra = hasConflict && unsaved && sync.remote.append;
    const problem = !!sync.failure || hasConflict;
    const msg = hasConflict
      ? unsaved
        ? sync.remote.mergeError || 'Not saved · Project board changed.'
        : 'A newer project board is available.'
      : sync.failure
        ? 'Not saved · ' + sync.failure
        : sync.saving
          ? 'Saving project board…'
          : unsaved
            ? 'Unsaved edits'
            : notice ||
              (sync.version ? 'Saved · v' + sync.version : 'New project board');
    return (
      <div className="project-board-bar" data-alert={problem}>
        <span role={problem ? 'alert' : 'status'}>{msg}</span>
        {question ? (
          <div className="project-board-confirm">
            <strong>
              {question === 'discard'
                ? 'Discard unsaved edits?'
                : question === 'reload'
                  ? 'Replace unsaved edits?'
                  : 'Copy ' +
                    question.items.length +
                    ' device items to this project?'}
            </strong>
            {question.items ? (
              <button
                type="button"
                onClick={() => {
                  try {
                    importItems(
                      validate({
                        ...sync.draft,
                        items: [
                          ...sync.draft.items,
                          ...copyBeside(sync.draft.items, question.items),
                        ],
                      }),
                    );
                  } catch {
                    say('Combined board exceeds the size limit.');
                    ask(null);
                  }
                }}
              >
                Copy items
              </button>
            ) : (
              <>
                <button type="button" onClick={download}>
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    question === 'discard'
                      ? latest.current.onClose()
                      : reload(false)
                  }
                >
                  {question === 'discard'
                    ? 'Discard and close'
                    : 'Discard and reload'}
                </button>
              </>
            )}
            <button type="button" onClick={() => ask(null)}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            {hasConflict ? (
              <>
                <button type="button" onClick={download}>
                  Export JSON
                </button>
                {extra && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        reload(true);
                      } catch {
                        sync.remote.mergeError =
                          'Not saved · Combined board too large. Export or remove items.';
                        refresh();
                      }
                    }}
                  >
                    Keep both
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (unsaved ? ask('reload') : reload(false))}
                >
                  Load latest
                </button>
              </>
            ) : (
              <>
                {sync.failure && (
                  <button type="button" onClick={download}>
                    Export JSON
                  </button>
                )}
                {!sync.failure && (
                  <button type="button" onClick={inspectDevice}>
                    Import device board
                  </button>
                )}
                {unsaved ? (
                  <button type="button" disabled={sync.saving} onClick={flush}>
                    {sync.failure ? 'Retry save' : 'Save now'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={sync.checking}
                    onClick={() => checkLatest(true)}
                  >
                    Check changes
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    );
  }
  if (!sync.base)
    return <Loading message={sync.loadError} retry={retry} close={onClose} />;
  const { epoch, generation } = sync;
  return (
    <Board
      key={sync.generation}
      employee={employee}
      onClose={close}
      project={{
        initial: sync.draft,
        onChange: (next) => {
          // An asynchronous file import may finish after this editor was replaced.
          if (epoch === sync.epoch && generation === sync.generation)
            edit(next);
        },
        toolbar,
      }}
    />
  );
}
