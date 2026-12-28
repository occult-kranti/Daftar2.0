import { Profile } from './Profile.jsx';
import { amend } from './notes.js';
import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  KeyRound,
  LockKeyhole,
  Server,
  Trash2,
  Upload,
} from 'lucide-react';
import { download } from '../studio/records.js';
import {
  providers,
  customName,
  example,
  invalid,
  workerName,
} from './env-spec.mjs';
import './connections.css';

const services = {
  cloudflare: 'Cloudflare',
  supabase: 'Supabase',
  custom: 'Custom service',
};
const title = (item) =>
  customName(item.name) ? item.name : services[item.name];
const statusMessage =
  'Could not load the project vault. Reload before using saved connections.';
const initial = { kind: 'custom', saved: false };
export function Connections(props) {
  if (!props.account || !props.current?.projectId) return null;
  return <ProjectConnections key={props.current.projectId} {...props} />;
}
function ProjectConnections({ api, current, account, act, busy }) {
  const { projectId } = current;
  const [saved, setSaved] = useState(null),
    [memory, setMemory] = useState([]);
  const [form, edit] = useState(initial),
    [notice, say] = useState(''),
    [error, warn] = useState('');
  const [worker, destination] = useState(''),
    [choice, select] = useState(''),
    [review, approve] = useState(null),
    [confirmName, type] = useState('');
  const generation = useRef(0),
    formNode = useRef(),
    status = useRef();
  const stored = saved?.items || [],
    combined = [...memory, ...stored];
  const custom = combined
    .filter((entry) => customName(entry.name))
    .sort(
      (a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name),
    );
  const listed = [
    ...combined.filter((entry) => !customName(entry.name)),
    ...custom,
  ];
  const cf = combined.some((entry) => entry.name === 'cloudflare');
  const temporary = (name) => memory.find((entry) => entry.name === name);
  const call = (op, data = {}) =>
    api('env' + op, { projectId, revision: saved?.revision || '', ...data });
  function reset() {
    approve(null);
    type('');
    warn('');
    say('');
  }
  async function reload() {
    const seq = ++generation.current;
    reset();
    try {
      const next = await call('List');
      if (seq !== generation.current) return;
      setSaved(next);
      setMemory((items) =>
        items.filter((e) => !next.items.some((k) => k.name === e.name)),
      );
      edit(initial);
    } catch {
      if (seq === generation.current) {
        setSaved(null);
        warn(statusMessage);
      }
    }
  }
  useEffect(() => {
    reload();
    return () => {
      generation.current++;
    };
  }, []);
  useEffect(() => {
    if (error || notice) status.current?.scrollIntoView({ block: 'nearest' });
  }, [error, notice]);
  async function run(fn) {
    warn('');
    say('');
    await act(async () => {
      try {
        await fn();
      } catch (e) {
        warn(e.message || 'Unable to complete this request.');
      }
    });
  }
  function change(next) {
    edit(next);
    reset();
    formNode.current?.reset();
  }
  function replace(item) {
    change({
      kind: customName(item.name) ? 'custom' : item.name,
      saved: !temporary(item.name),
      name: item.name,
      group: item.group,
    });
    formNode.current?.scrollIntoView({ block: 'center' });
  }
  function submit(event) {
    event.preventDefault();
    if (!saved || busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const entry =
      form.kind === 'custom'
        ? {
            group: data.group.trim(),
            name: data.name.trim(),
            value: data.value,
          }
        : form.kind === 'cloudflare'
          ? { name: 'cloudflare', id: data.id.trim(), token: data.token.trim() }
          : {
              name: 'supabase',
              url: data.url.trim().replace(/\/$/, ''),
              key: data.key.trim(),
            };
    const reason = invalid(entry);
    if (reason) {
      warn(reason);
      return;
    }
    if (!form.name && combined.some((item) => item.name === entry.name)) {
      warn('Already configured. Use Replace on the existing entry.');
      return;
    }
    if (form.name && form.name !== entry.name) {
      warn('The connection name changed. Start again.');
      return;
    }
    if (
      form.name &&
      !confirm('Replace ' + title(entry) + ' for ' + current.title + '?')
    )
      return;
    reset();
    event.currentTarget.reset();
    run(async () => {
      if (form.saved) setSaved(await call('Save', { entry }));
      else
        setMemory((items) => [
          ...items.filter((item) => item.name !== entry.name),
          entry,
        ]);
      edit(initial);
      say(
        title(entry) +
          (form.saved
            ? ' saved to the encrypted project vault.'
            : ' added to this panel only.'),
      );
    });
  }
  function remove(item) {
    if (
      !confirm(
        'Remove ' +
          title(item) +
          ' from ' +
          current.title +
          '? This will not revoke provider access or remove secrets already uploaded to Workers.',
      )
    )
      return;
    reset();
    run(async () => {
      if (temporary(item.name))
        setMemory((items) => items.filter((e) => e.name !== item.name));
      else setSaved(await call('Remove', { name: item.name }));
      if (form.name === item.name) edit(initial);
      if (choice === item.name) select('');
      say(title(item) + ' removed.');
    });
  }
  function test(item) {
    reset();
    run(async () => {
      await call('Test', { name: item.name, temporary: temporary(item.name) });
      say(
        item.name === 'cloudflare'
          ? 'Cloudflare allowed listing Workers. Write access was not tested.'
          : 'Supabase accepted the publishable key for Auth settings.',
      );
    });
  }
  function send(push) {
    const data = {
      name: choice,
      worker,
      cloudflare: temporary('cloudflare'),
      variable: temporary(choice),
    };
    run(async () => {
      if (!push) {
        approve(await call('Review', data));
        type('');
      } else {
        approve(null);
        type('');
        await call('Push', {
          ...data,
          ticket: review.ticket,
          replace: review.replace,
          confirm: confirmName,
        });
        say(
          choice +
            ' uploaded to ' +
            worker +
            '. Check the active deployment in Cloudflare.',
        );
      }
    });
  }
  return (
    <section className="pc" aria-label="Project connections">
      <div className="pc-title">
        <Server />
        <div>
          <small>
            {current.name} / {current.title}
          </small>
          <h3>Project connections</h3>
        </div>
      </div>
      <p>Configure account-wide services in Account → Connections.</p>
      <div className="pc-badges">
        {[
          ['github', 'GitHub'],
          ['openai', 'OpenAI'],
          ['anthropic', 'Claude'],
        ].map(([key, label]) => (
          <span key={key} data-on={!!account[key]}>
            {label} ·{' '}
            {account[key]
              ? key === 'openai' && account.bootstrapOpenai
                ? 'Office key'
                : 'Linked'
              : 'Not linked'}
          </span>
        ))}
      </div>
      <p>
        Project values stay out of prompts, boards and backups. Never put
        secrets in names or group labels.
      </p>
      <div className="pc-row">
        <button disabled={busy} onClick={reload}>
          Reload vault
        </button>
        <button
          disabled={!combined.length || busy}
          onClick={() =>
            download([{ path: '.env.example', content: example(combined) }])
          }
        >
          <Download />
          Export .env.example
        </button>
      </div>
      <small>
        Exports contain names and placeholders only. Reloading uses saved
        entries if a name conflicts.
      </small>
      <div ref={status} aria-live="polite">
        {error ? (
          <p role="alert">{error}</p>
        ) : notice ? (
          <p role="status">{notice}</p>
        ) : !saved ? (
          <small>Opening vault…</small>
        ) : null}
      </div>
      <Profile
        known={new Set(combined.map((entry) => entry.name))}
        disabled={!saved}
        busy={busy}
        prepare={(name, group) => {
          change({ kind: 'custom', suggestion: name, group, saved: false });
          requestAnimationFrame(() => {
            formNode.current?.scrollIntoView({ block: 'nearest' });
            formNode.current?.elements.namedItem('value')?.focus();
          });
        }}
        add={(text) =>
          run(async () => {
            await amend(api, projectId, [{ text }]);
            say(
              'Template names saved on Donna’s board. Include board notes in Assign to use them.',
            );
          })
        }
      />
      {listed.length > 0 && (
        <div className="pc-list">
          {listed.map((item) => (
            <div key={item.name} className="pc-row">
              <div>
                <strong>{title(item)}</strong>
                <small>
                  {item.group && item.group + ' · '}
                  {temporary(item.name) ? 'Panel only' : 'Encrypted vault'}
                </small>
              </div>
              {Object.hasOwn(providers, item.name) && (
                <button
                  aria-label={'Test ' + title(item)}
                  disabled={busy || !saved}
                  onClick={() => test(item)}
                >
                  Test
                </button>
              )}
              <button
                disabled={busy || !saved}
                aria-label={'Replace ' + title(item)}
                onClick={() => replace(item)}
              >
                Replace
              </button>
              <button
                disabled={busy}
                title="Remove"
                aria-label={'Remove ' + title(item)}
                onClick={() => remove(item)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      )}
      <form
        className="pc-box"
        key={form.kind + ':' + (form.name || form.suggestion || '')}
        autoComplete="off"
        ref={formNode}
        onSubmit={submit}
      >
        <h4>
          <KeyRound />
          {form.name ? 'Replace ' + title(form) : 'Add a connection'}
        </h4>
        <label>
          Service
          <select
            aria-label="Service"
            disabled={busy || !!form.name}
            value={form.kind}
            onChange={(e) => change({ kind: e.target.value, saved: false })}
          >
            {Object.entries(services).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {form.kind === 'custom' ? (
          <>
            <div className="pc-pair">
              <label>
                Service group
                <input
                  name="group"
                  required
                  maxLength={40}
                  defaultValue={form.group}
                  placeholder="Payments"
                />
              </label>
              <label>
                Variable name
                <input
                  name="name"
                  required
                  maxLength={64}
                  defaultValue={form.name || form.suggestion}
                  readOnly={!!form.name}
                  placeholder="PAYMENTS_TOKEN"
                  spellCheck="false"
                />
              </label>
            </div>
            <Private name="value" label="Variable value" />
            <small>
              Use uppercase names. System, public and provider names are
              reserved. Custom values are never tested against arbitrary URLs.
            </small>
          </>
        ) : form.kind === 'cloudflare' ? (
          <>
            <Private name="id" label="Cloudflare account ID" />
            <Private name="token" label="Cloudflare API token" />
            <small>
              Scope the token to one account. Test reads the Worker list. Upload
              requires Workers Scripts edit access.
            </small>
          </>
        ) : (
          <>
            <Private name="url" label="Supabase project URL" />
            <Private name="key" label="Supabase publishable key" />
            <small>
              Use a hosted .supabase.co URL and an sb_publishable_ key. Test
              reads Auth settings. This does not change Daftar backups.
            </small>
          </>
        )}
        <label className="pc-check">
          <input
            type="checkbox"
            checked={form.saved}
            disabled={!!form.name || busy}
            onChange={(e) => edit({ ...form, saved: e.target.checked })}
          />
          <LockKeyhole />
          Save in encrypted project vault
        </label>
        <small>
          {form.saved
            ? 'The office server encrypts and decrypts these values. Remove them here when no longer needed.'
            : 'Temporary values disappear when you leave this panel. Test, review and upload send the required values to the office server.'}
        </small>
        <div className="pc-row">
          <button className="pc-go" disabled={busy || !saved}>
            {form.name
              ? 'Confirm replacement'
              : form.saved
                ? 'Save encrypted'
                : 'Add temporarily'}
          </button>
          {form.name && (
            <button type="button" onClick={() => change(initial)}>
              Cancel
            </button>
          )}
        </div>
      </form>
      <section className="pc-box">
        <h4>
          <Cloud />
          Cloudflare Worker secret
        </h4>
        <p>
          Upload one custom value to an existing Worker you control. Its code
          can read the secret. Cloudflare may deploy a new version immediately.
        </p>
        {!cf || !custom.length ? (
          <small>Connect Cloudflare and add a custom variable to begin.</small>
        ) : (
          <>
            <label>
              Custom variable
              <select
                aria-label="Custom variable"
                disabled={busy || !!review}
                value={choice}
                onChange={(e) => {
                  select(e.target.value);
                  reset();
                }}
              >
                <option value="">Select a variable</option>
                {custom.map((item) => (
                  <option value={item.name} key={item.name}>
                    {item.group} / {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Existing Worker name
              <input
                disabled={busy || !!review}
                value={worker}
                onChange={(e) => {
                  destination(e.target.value);
                  reset();
                }}
                maxLength={63}
                placeholder="my-worker"
              />
            </label>
            {!review ? (
              <button
                className="pc-go"
                disabled={busy || !saved || !choice || !workerName(worker)}
                onClick={() => send(false)}
              >
                Review Worker settings
              </button>
            ) : (
              <>
                <strong>
                  {review.replace ? 'Overwrite' : 'Create'} {choice} on {worker}
                </strong>
                <label>
                  Type {worker} to approve within 2 minutes
                  <input
                    autoComplete="off"
                    value={confirmName}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <div className="pc-row">
                  <button
                    className="pc-go"
                    disabled={busy || worker !== confirmName}
                    onClick={() => send(true)}
                  >
                    <Upload />
                    Upload secret
                  </button>
                  <button disabled={busy} onClick={reset}>
                    Cancel
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </section>
  );
}
function Private({ name, label }) {
  return (
    <label>
      {label}
      <input
        name={name}
        type="password"
        autoComplete="new-password"
        spellCheck="false"
        autoCapitalize="none"
        required
      />
    </label>
  );
}
