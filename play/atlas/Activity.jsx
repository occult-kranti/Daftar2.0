import React, { useState, useEffect } from 'react';
import {
  GitBranch,
  ArrowRight,
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  LocateFixed,
} from 'lucide-react';
import { jobKey, progress } from './layout.js';
import { history, download } from '../studio/records.js';

export const activeJob = (j) =>
  ['running', 'queued', 'delivering', 'waiting'].includes(j.state);
export const person = (s) => (s ? s[0].toUpperCase() + s.slice(1) : 'Donna');
export function team(j) {
  let agents = j.agents;
  if (typeof agents === 'string')
    try {
      agents = JSON.parse(agents);
    } catch {
      agents = [];
    }
  return [...(agents || []), 'donna'];
}
export function describe(j) {
  const { label, cursor, total } = progress(j),
    now = j.activity?.current;
  return [
    label,
    total ? cursor + '/' + total + ' turns' : null,
    now &&
      (j.state === 'running'
        ? 'Active '
        : j.state === 'blocked'
          ? 'Blocked '
          : 'Next ') +
        person(now.employee) +
        ' · phase ' +
        now.phase +
        ', round ' +
        now.round,
    j.issue,
  ]
    .filter(Boolean)
    .join(' · ');
}
function GitLine({ git }) {
  if (!git) return null;
  const posted = git.url?.startsWith('https://github.com/');
  const description =
    git.repo + ' · ' + git.branch + (git.commit ? ' · ' + git.commit : '');
  const content = (
    <>
      <GitBranch />
      <span>{git.branch}</span>
      <strong>
        {git.status === 'context' ? 'Source ' : ''}
        {posted ? git.commit.slice(0, 7) : 'Planned'}
      </strong>
    </>
  );
  return posted ? (
    <a
      href={git.url}
      rel="noopener noreferrer"
      target="_blank"
      title={description}
      aria-label={description}
      className="ac-git"
    >
      {content}
    </a>
  ) : (
    <div className="ac-git" title={description}>
      {content}
    </div>
  );
}

function Detail({ job, api, pid, close, control }) {
  const [full, show] = useState(null),
    [problem, error] = useState('');
  // Load the full text only for the selected card. Live steps above use the short feed.
  useEffect(() => {
    let ignore = false;
    const load = job.device
      ? history('get', job.id)
      : api('job', { id: job.id, projectId: pid });
    load
      .then((value) => {
        if (ignore) return;
        if (!value || (value.project || null) !== (pid || null))
          throw Error('This run is no longer available.');
        show(value);
      })
      .catch((e) => {
        if (!ignore) error(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [job.id, pid, activeJob(job)]);
  const handoffs = (
    full?.handoffs ||
    full?.events?.filter((e) => e.type === 'complete') ||
    []
  )
    .slice()
    .reverse();
  const output = full?.output || full?.text;
  const canStop = job.device
    ? activeJob(job)
    : ['running', 'waiting', 'queued'].includes(job.state);
  const retry = ['blocked', 'review'].includes(job.state) && !job.device;
  return (
    <div
      className="ac-inline-result"
      data-no-drag=""
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ac-line">
        <button onClick={close}>
          Collapse <ChevronUp />
        </button>
        {canStop && <button onClick={() => control('stop', job)}>Stop</button>}
        {retry && <button onClick={() => control('retry', job)}>Resume</button>}
        {output && (
          <button
            onClick={() =>
              download([
                {
                  path:
                    'delivery.' + (full.spec?.format || full.format || 'md'),
                  content: output,
                },
              ])
            }
          >
            <ArrowDownToLine />
            Save file
          </button>
        )}
      </div>
      <div className="ac-result-text" tabIndex={0}>
        {problem && <span role="alert">{problem}</span>}
        {job.issue && <p>{job.issue}</p>}
        {job.git && (
          <p>
            {job.git.repo} · {job.git.branch} {job.git.commit?.slice(0, 8)}
          </p>
        )}
        {output && <pre>{output}</pre>}
        {!full && !problem ? 'Loading…' : null}
        {handoffs.map((h, i) => (
          <details key={h.step ?? h.turn ?? i}>
            <summary>
              {person(h.employee)} · Phase {h.phase} · Round {h.round}
            </summary>
            <pre>{h.text}</pre>
          </details>
        ))}
        {!output && !handoffs.length && full && <p>{job.brief}</p>}
      </div>
    </div>
  );
}
export function Task({
  job,
  point,
  index,
  expanded,
  toggle,
  api,
  pid,
  control,
  following,
  follow,
  disconnected,
}) {
  const { label, cursor, total, percent } = progress(job);
  const { current, handoffs = [] } = job.activity || {};
  const live = activeJob(job),
    offline = disconnected && !job.device && live;
  const active =
    job.state === 'running' && !offline
      ? job.active?.length
        ? job.active
        : [current?.employee]
      : [];
  const names = team(job);
  const step = current || handoffs[0];
  const phase = step ? 'P' + step.phase + ' · R' + step.round : '';
  return (
    <article
      className={
        'ac-card ac-task' +
        (expanded ? ' is-open' : '') +
        (following ? ' is-followed' : '')
      }
      data-state={job.state}
      data-card={jobKey(job)}
      style={{ left: point.x, top: point.y }}
      aria-label={'Task ' + index + '. ' + job.brief}
    >
      <div className="ac-line">
        <span className="ac-state">{offline ? 'Reconnecting' : label}</span>
        <span>
          #{index} · {job.device ? 'Device' : job.provider}{' '}
          {phase && '· ' + phase}
        </span>
        <button
          className="ac-track"
          aria-label={following ? 'Stop following' : 'Follow task ' + index}
          title={following ? 'Stop following' : 'Follow this task'}
          aria-pressed={following}
          onClick={follow}
        >
          <LocateFixed />
        </button>
      </div>
      <b title={job.brief}>{job.brief || 'Untitled task'}</b>
      <div className="ac-agents" aria-label="Agent swarm">
        {names.map((name, i) => (
          <React.Fragment key={name}>
            {i === names.length - 1 && i > 0 ? <ArrowRight /> : null}
            <span
              data-active={active.includes(name)}
              title={
                person(name) + (active.includes(name) ? ' is working' : '')
              }
            >
              {person(name)}
            </span>
          </React.Fragment>
        ))}
      </div>
      <div className="ac-steps">
        {job.issue ? (
          <div className="ac-problem" title={job.issue}>
            {job.issue}
          </div>
        ) : (
          handoffs.slice(0, 2).map((h) => (
            <div key={h.step} title={person(h.employee) + ' · ' + h.summary}>
              <strong>{person(h.employee)}</strong>{' '}
              {h.summary || 'Handoff saved'}
            </div>
          ))
        )}
        {!job.issue && !handoffs.length && (
          <div>
            {current
              ? (active.length ? 'Working · ' : 'Next · ') +
                person(current.employee)
              : job.status || label}
          </div>
        )}
      </div>
      <GitLine git={job.git} />
      <div className="ac-line ac-meta">
        <span>
          {cursor} / {total} turns
        </span>
        <button aria-expanded={expanded} onClick={toggle}>
          {expanded
            ? 'Close'
            : job.state === 'done'
              ? 'Open result'
              : 'Handoffs'}
          {expanded ? <ChevronUp /> : <ChevronDown />}
        </button>
      </div>
      <progress aria-label="Task progress" value={percent} max="100" />
      {expanded && (
        <Detail
          job={job}
          api={api}
          pid={pid}
          close={toggle}
          control={control}
        />
      )}
    </article>
  );
}
