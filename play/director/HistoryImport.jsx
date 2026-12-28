import React, { useState } from 'react';
import { extract, pinText, scrub } from './imports.mjs';
import { amend } from './notes.js';
import { FileUp } from 'lucide-react';
export function HistoryImport({ api, projectId, open, act, busy }) {
  const [rows, set] = useState([]),
    [filter, search] = useState(''),
    [picked, select] = useState({}),
    [paste, write] = useState('');
  const [loaded, count] = useState({ size: 0, files: 0 });
  const chosen = Object.entries(picked);
  function clear() {
    set([]);
    select({});
    search('');
    count({ size: 0, files: 0 });
  }
  async function load(files) {
    const next = {
      files: loaded.files + files.length,
      size: loaded.size + files.reduce((sum, f) => sum + f.size, 0),
    };
    if (next.files > 8 || next.size > 16 * 1024 * 1024)
      throw Error('Choose up to eight files totaling 16 MB.');
    const data = [];
    for (const file of files)
      data.push(...extract(await file.text(), file.name));
    const seen = new Set(
      rows.map((r) => r.source + '\n' + r.title + '\n' + r.text),
    );
    const more = data.filter((r) => {
      const key = r.source + '\n' + r.title + '\n' + r.text;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!more.length)
      throw Error('These conversations are already in the list.');
    set([...rows, ...more]);
    count(next);
    search('');
  }
  const matches = rows
    .map((r, i) => ({ ...r, i }))
    .filter((r) =>
      (r.source + ' ' + r.title)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    );
  function save() {
    act(async () => {
      const items = chosen.map(([key, text]) => ({
        text: pinText(rows[key], text),
      }));
      if (paste.trim())
        items.push({
          text: pinText({ title: 'Pasted text', source: 'Document' }, paste),
        });
      await amend(api, projectId, items);
      clear();
      write('');
      open('donna');
    });
  }
  return (
    <div className="dd-import">
      <h2>Bring in conversations</h2>
      <p>
        ChatGPT sign-in and Claude API access don’t read your chats. Unzip your
        exports and add conversations.json files together or one at a time. Only
        the excerpts you pin leave this browser.
      </p>
      <label>
        ChatGPT, Claude or documents · 16 MB total
        <input
          type="file"
          multiple
          accept=".json,.txt,.md"
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files);
            e.target.value = '';
            if (files.length) act(() => load(files));
          }}
        />
      </label>
      {rows.length > 0 && (
        <>
          <button disabled={busy} onClick={clear}>
            Clear imported files
          </button>
          <label>
            Find by title or provider
            <input value={filter} onChange={(e) => search(e.target.value)} />
          </label>
          <p>
            {matches.length} matches · {chosen.length} of 8 selected · Review
            the last 4,000 characters of each or edit below.
          </p>
          <div className="dd-pick">
            {matches.slice(0, 80).map((r) => (
              <label className="dd-check" key={r.i}>
                <input
                  type="checkbox"
                  checked={Object.hasOwn(picked, r.i)}
                  disabled={
                    busy || (!Object.hasOwn(picked, r.i) && chosen.length >= 8)
                  }
                  onChange={(e) => {
                    const next = { ...picked };
                    if (e.target.checked) next[r.i] = r.text.slice(-4000);
                    else delete next[r.i];
                    select(next);
                  }}
                />
                {r.source} · {r.title}
              </label>
            ))}
            {matches.length > 80 && (
              <small>Showing 80. Narrow the search to find another chat.</small>
            )}
          </div>
          {chosen.map(([key, text]) => (
            <label key={key}>
              {rows[key].source} · {rows[key].title}
              <textarea
                rows={5}
                maxLength={4000}
                disabled={busy}
                value={text}
                onChange={(e) => select({ ...picked, [key]: e.target.value })}
              />
            </label>
          ))}
        </>
      )}
      <label>
        Or paste an excerpt from a page
        <textarea
          rows={3}
          value={paste}
          maxLength={4000}
          disabled={busy}
          onChange={(e) => write(e.target.value)}
          onBlur={() => write(scrub(paste))}
        />
      </label>
      <p className="dd-hint">
        Check for sensitive data. Automatic masking can miss secrets. Pinned
        text stays on Donna’s board until you remove it. Enable board notes in
        Chat or Assign to share recent excerpts with a model.
      </p>
      <button
        className="dd-go"
        disabled={
          busy ||
          (!chosen.length && !paste.trim()) ||
          chosen.some(([, v]) => !v.trim())
        }
        onClick={save}
      >
        <FileUp />
        Pin to Donna’s board
      </button>
    </div>
  );
}
