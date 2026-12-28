import React, { useState } from 'react';
import './dispatch.css';

const team = {
  daisy: 'Daisy',
  arthur: 'Arthur',
  henry: 'Henry',
  inez: 'Inez',
  nora: 'Nora',
};
const labels = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  mixed: 'OpenAI Donna + Claude team',
  local: 'Qwen · office server',
  device: 'Qwen · this device',
};

export function Dispatch(props) {
  const { intent, workspace, pid } = props;
  const providers = ['openai', 'anthropic', 'local'].filter(
    (p) => pid && workspace?.providers?.includes(p),
  );
  if (providers.includes('openai') && providers.includes('anthropic'))
    providers.unshift('mixed');
  providers.push('device');
  // Discard approvals and pending repo lookups when the project or request changes.
  const key = JSON.stringify([
    pid,
    intent.type,
    intent.agent,
    intent.prefill,
    providers,
    workspace?.git,
  ]);
  return <Review key={key} providers={providers} {...props} />;
}

function Review({
  intent,
  workspace,
  api,
  pid,
  onStart,
  onCancel,
  onAdvanced,
  busy,
  providers,
}) {
  const report = intent.type === 'report';
  const [brief, write] = useState(intent.prefill || '');
  const [provider, choose] = useState(providers[0]);
  const [agents, pick] = useState(() => [
    ...new Set(
      [intent.agent, 'daisy', 'arthur'].filter((a) => Object.hasOwn(team, a)),
    ),
  ]);
  const [[phases, rounds], setPlan] = useState([1, 1]);
  const [consent, pay] = useState(false);
  const [approveGit, grant] = useState(false);
  const [target, review] = useState(null);
  const [loading, check] = useState(false);
  const [error, warn] = useState('');
  const device = provider === 'device';
  const paid = !device && provider !== 'local';
  const turns = phases * rounds * (agents.length + 1);
  const locked = busy || loading;
  const valid = report
    ? !!pid
    : brief.trim() &&
      brief.length <= 4000 &&
      agents.length >= 2 &&
      (!paid || consent) &&
      (!target || approveGit);

  function reset() {
    pay(false);
    grant(false);
  }
  function toggle(a) {
    reset();
    pick(agents.includes(a) ? agents.filter((v) => v !== a) : [...agents, a]);
  }
  async function destination() {
    reset();
    warn('');
    if (target) {
      review(null);
      return;
    }
    check(true);
    try {
      const snapshot = await api('repo', { projectId: pid });
      if (
        !snapshot?.private ||
        !snapshot.repo ||
        !snapshot.base ||
        !snapshot.sha
      )
        throw Error();
      review(snapshot);
    } catch {
      warn(
        'Could not verify a private repository. Check GitHub access or continue without export.',
      );
    } finally {
      check(false);
    }
  }
  function start() {
    if (locked || !valid) return;
    if (report) return onStart({ provider: 'report' });
    const spec = {
      provider,
      brief: brief.trim(),
      agents,
      phases,
      rounds,
      format: 'md',
    };
    if (device) return onStart(spec);
    const publish = !!(workspace?.git && target && approveGit);
    onStart({
      ...spec,
      notes: false,
      consent: paid && consent,
      publish,
      approveGit: publish,
      ...(publish ? { target } : {}),
    });
  }
  return (
    <section
      aria-label={report ? 'Review report' : 'Review task'}
      className="dispatch"
    >
      {report ? (
        <p>
          {pid
            ? 'Donna will compile a project status report from existing records. No AI credits.'
            : 'Open a project to queue a status report.'}
        </p>
      ) : (
        <>
          <textarea
            aria-label="Task brief"
            placeholder="What should Donna and the team deliver?"
            rows={3}
            maxLength={4000}
            disabled={locked}
            value={brief}
            onChange={(e) => {
              reset();
              write(e.target.value);
            }}
          />
          <label className="dispatch-row">
            Provider
            <select
              aria-label="Task provider"
              disabled={locked}
              value={provider}
              onChange={(e) => {
                reset();
                review(null);
                warn('');
                choose(e.target.value);
              }}
            >
              {providers.map((p) => (
                <option key={p} value={p}>
                  {labels[p]}
                </option>
              ))}
            </select>
          </label>
          <div
            className="dispatch-team"
            role="group"
            aria-label="Pick 2 to 5 specialists"
          >
            <span>Donna + {agents.length < 2 ? 'pick at least 2' : ''}</span>
            {Object.entries(team).map(([a, name]) => (
              <button
                type="button"
                key={a}
                aria-pressed={agents.includes(a)}
                disabled={locked}
                onClick={() => toggle(a)}
              >
                {name}
              </button>
            ))}
          </div>
          <div
            className="dispatch-row"
            role="group"
            aria-label="Phases by rounds"
          >
            <span>Phases × rounds</span>
            {[
              [1, 1],
              [3, 5],
              [12, 5],
            ].map(([p, r]) => (
              <button
                type="button"
                key={p}
                disabled={locked}
                aria-pressed={phases === p}
                onClick={() => {
                  reset();
                  setPlan([p, r]);
                }}
              >
                {p} × {r}
              </button>
            ))}
          </div>
          <p aria-live="polite">
            {turns} turns · Markdown ·{' '}
            {device
              ? 'No API fees. First use downloads 491 MB. Keep this tab open.'
              : paid
                ? 'Billed by token. Final cost varies.'
                : 'Runs on the office server without provider fees.'}
          </p>
          {!device && workspace?.git && (
            <>
              <button
                className="dispatch-git"
                type="button"
                disabled={locked}
                onClick={destination}
              >
                {loading
                  ? 'Checking GitHub…'
                  : target
                    ? 'Remove Git export'
                    : 'Review Git destination'}
              </button>
              {error && <p role="alert">{error}</p>}
              {target && (
                <label className="dispatch-check">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={approveGit}
                    onChange={(e) => grant(e.target.checked)}
                  />
                  <span>
                    Publish the final file to a new private branch of{' '}
                    <strong>{target.repo}</strong> from {target.base} @{' '}
                    {target.sha.slice(0, 8)}.
                  </span>
                </label>
              )}
            </>
          )}
          {paid && (
            <label className="dispatch-check">
              <input
                type="checkbox"
                disabled={locked}
                checked={consent}
                onChange={(e) => pay(e.target.checked)}
              />
              <span>
                Approve {turns} paid calls to {labels[provider]} with the brief,
                handoffs and project evidence.
              </span>
            </label>
          )}
        </>
      )}
      <div className="dispatch-actions">
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        {!report && (
          <button
            type="button"
            disabled={locked}
            onClick={() => onAdvanced(brief)}
          >
            Advanced
          </button>
        )}
        <button
          className="dispatch-go"
          type="button"
          onClick={start}
          disabled={locked || !valid}
        >
          {report ? 'Queue report' : device ? 'Start task' : 'Queue task'}
        </button>
      </div>
    </section>
  );
}
