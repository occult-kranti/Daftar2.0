import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GitBranch, X } from 'lucide-react';
import { snapshot } from './git-files.mjs';
import { reviewGitHub } from './git-github.mjs';
import './publish.css';

async function callLocal(headers, operation, body) {
  const res = await fetch('/api/studio/git/' + operation, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { ...headers?.(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok)
    throw Error(
      'Local Git unavailable. Check manager access and review again.',
    );
  return res.json();
}

function ExportDialog({ files, headers, local, close }) {
  const dialog = useRef(null),
    pat = useRef(null),
    busy = useRef(false),
    active = useRef(null);
  const [available, setAvailable] = useState(false);
  const [target, setTarget] = useState('github');
  const [repo, setRepo] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [selection] = useState(() => {
    try {
      return snapshot(files);
    } catch (e) {
      return { error: e.message };
    }
  });
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    if (local)
      callLocal(headers, 'status')
        .then((r) => setAvailable(r.enabled === true))
        .catch(() => {});
    const wipe = () => {
      if (pat.current) pat.current.value = '';
      active.current?.forget?.();
    };
    window.addEventListener('pagehide', wipe);
    return () => {
      wipe();
      window.removeEventListener('pagehide', wipe);
      element.close();
    };
  }, []);
  function reset() {
    active.current?.forget?.();
    active.current = null;
    setReview(null);
    setConfirmed(false);
    setError('');
  }
  useEffect(() => {
    if (!review || pending || receipt) return;
    const timer = setTimeout(
      () => {
        reset();
        setError('Review expired. Please check the destination again.');
      },
      Math.max(0, review.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [review, pending, receipt]);
  async function connect() {
    if (busy.current) return;
    busy.current = true;
    setError('');
    setPending(true);
    try {
      let item;
      if (target === 'github') {
        if (!window.isSecureContext || window.top !== window.self)
          throw Error('Open this studio directly over HTTPS or localhost.');
        const token = pat.current.value.trim();
        pat.current.value = '';
        item = await reviewGitHub(selection.files, repo.trim(), token);
      } else {
        const result = await callLocal(headers, 'preview', {
          files: selection.files,
        });
        item = {
          ...result,
          repo: 'Local export repository',
          visibility: 'Server only',
          publish: () =>
            callLocal(headers, 'create', {
              ticket: result.ticket,
              branch: result.branch,
              confirm: true,
            }),
        };
      }
      active.current = item;
      setReview(item);
    } catch (e) {
      setError(e.message);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function publish() {
    if (!review || !confirmed || busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const result = await review.publish();
      setReceipt(result);
    } catch (e) {
      reset();
      setError(e.message);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <dialog
      className="daftar-export"
      ref={dialog}
      aria-labelledby="daftar-export-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy.current) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPaste={(e) => e.stopPropagation()}
    >
      <div className="dg-head">
        <h2 id="daftar-export-title">
          <GitBranch /> {receipt ? 'Branch created' : 'Export to Git'}
        </h2>
        <button
          type="button"
          aria-label="Close export"
          disabled={pending}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {selection.error ? (
        <p role="alert">{selection.error}</p>
      ) : receipt ? (
        <div className="dg-body">
          <strong>{receipt.branch}</strong>
          <code>{receipt.commit}</code>
          {target === 'github' && receipt.url ? (
            <a href={receipt.url} target="_blank" rel="noopener noreferrer">
              View files on GitHub ↗
            </a>
          ) : (
            <p>Saved in the local Git repository.</p>
          )}
          <button type="button" className="dg-primary" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <div className="dg-body">
          <div className="dg-files">
            <strong>
              {selection.files.length}{' '}
              {selection.files.length === 1 ? 'file' : 'files'} ·{' '}
              {selection.bytes.toLocaleString()} bytes
            </strong>
            {selection.files.map((f) => (
              <details key={f.path}>
                <summary>{f.path}</summary>
                <pre>{f.content || '(empty file)'}</pre>
              </details>
            ))}
          </div>
          {!review ? (
            <React.Fragment>
              {available && (
                <label>
                  Destination
                  <select
                    disabled={pending}
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setError('');
                    }}
                  >
                    <option value="github">GitHub</option>
                    <option value="local">Local Git repository</option>
                  </select>
                </label>
              )}
              {target === 'github' ? (
                <>
                  <label>
                    Repository
                    <input
                      disabled={pending}
                      value={repo}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="owner/repository"
                      onChange={(e) => setRepo(e.target.value)}
                    />
                  </label>
                  <label>
                    Fine-grained GitHub token
                    <input
                      type="password"
                      disabled={pending}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="One repository · Contents read and write"
                      ref={pat}
                    />
                  </label>
                  <p>
                    Use a short-lived token for this repository only. It goes
                    directly to GitHub and is forgotten after this review.
                    Checking access sends no files.
                  </p>
                </>
              ) : (
                <p>
                  Review sends these files to your local Daftar server for three
                  minutes. Creating a branch requires a separate confirmation.
                </p>
              )}
              <button
                type="button"
                className="dg-primary"
                disabled={pending}
                onClick={connect}
              >
                {pending ? 'Checking…' : 'Review destination'}
              </button>
            </React.Fragment>
          ) : (
            <>
              <div className="dg-destination">
                <strong>
                  {review.repo} · {review.visibility}
                </strong>
                <span>New branch</span>
                <code>{review.branch}</code>
                <span>New folder</span>
                <code>{review.folder}/</code>
                <span>
                  {review.base
                    ? 'Base commit ' + review.base.slice(0, 12)
                    : 'Independent root commit'}
                </span>
              </div>
              {target === 'github' && (
                <p>
                  {review.visibility === 'Public'
                    ? 'Anyone will be able to read these files. '
                    : ''}
                  A push may trigger repository automation. Check workflows and
                  remove secrets first.
                </p>
              )}
              <label className="dg-check">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={pending}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I reviewed the files and approve this new branch.
              </label>
              <div className="dg-actions">
                <button type="button" disabled={pending} onClick={reset}>
                  Back
                </button>
                <button
                  type="button"
                  className="dg-primary"
                  disabled={!confirmed || pending}
                  onClick={publish}
                >
                  {pending ? 'Creating…' : 'Create branch'}
                </button>
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </dialog>
  );
}

export function Publish({ files, headers, local = false }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="studio-publish"
        onClick={() => setOpen(true)}
        disabled={!files?.length}
      >
        <GitBranch /> Export to Git
      </button>
      {open &&
        createPortal(
          <ExportDialog
            files={files}
            headers={headers}
            local={local}
            close={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
