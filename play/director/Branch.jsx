import React from 'react';
import { GitBranch, Pin } from 'lucide-react';
import { amend } from './notes.js';
export function Branch({
  api,
  projectId,
  act,
  busy,
  branch,
  change,
  preview,
  show,
  accept,
  report,
  setAccept,
  open,
}) {
  return (
    <div className="dd-branch">
      <label>
        Reference branch
        <input
          value={branch}
          placeholder="Default branch"
          maxLength={200}
          disabled={busy}
          onChange={(e) => {
            change(e.target.value);
            show(null);
            setAccept(false);
          }}
        />
      </label>
      <button
        disabled={busy}
        onClick={() =>
          act(async () => {
            setAccept(false);
            show(null);
            show(await api('commits', { projectId, branch: branch.trim() }));
          })
        }
      >
        <GitBranch />
        Review commits
      </button>
      {preview && (
        <>
          <p>
            {preview.repo} / {preview.branch}
          </p>
          {preview.commits.map((c) => (
            <div className="dd-ref" key={c.sha}>
              <a href={c.url} target="_blank" rel="noreferrer">
                <code>{c.sha.slice(0, 8)}</code> {c.message}
              </a>
              <button
                aria-label={'Pin ' + c.sha.slice(0, 8) + ' to Donna’s board'}
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await amend(api, projectId, [
                      {
                        text:
                          '[Git] ' +
                          preview.repo +
                          ' / ' +
                          preview.branch +
                          ' @ ' +
                          c.sha.slice(0, 12) +
                          ' · ' +
                          c.message,
                      },
                    ]);
                    open('donna');
                  })
                }
              >
                <Pin />
              </button>
            </div>
          ))}
          {!report && (
            <label className="dd-check">
              <input
                type="checkbox"
                checked={accept}
                disabled={busy || !preview.commits.length}
                onChange={(e) => setAccept(e.target.checked)}
              />
              Share these commit subjects and references in this run. No file
              contents.
            </label>
          )}
        </>
      )}
    </div>
  );
}
