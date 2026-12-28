import { authorize, quote, sendPaid, recordReceipt } from './paid.mjs';
import {
  isText,
  messages,
  write,
  textArtifact,
  providers,
} from './writing.mjs';
import { preparePlans, selectedPlan } from './planner.mjs';
import { ledger, budget, reserve, settle, localUsage } from './ledger.mjs';
import { randomUUID } from 'node:crypto';
import {
  profile,
  remember,
  reflect,
  learn,
  recall,
  skills,
} from './memory.mjs';

export function setup(db) {
  ledger(db);
  preparePlans(db);
  db.exec(`CREATE TABLE IF NOT EXISTS jobs(
    workspace TEXT, id TEXT, data TEXT, PRIMARY KEY(workspace,id));
    CREATE TABLE IF NOT EXISTS remote_receipts(provider TEXT,receipt TEXT,attempt TEXT UNIQUE,PRIMARY KEY(provider,receipt));
    CREATE TABLE IF NOT EXISTS commands(workspace TEXT, actor TEXT, key TEXT, digest TEXT, job TEXT, PRIMARY KEY(workspace,actor,key))`);
}

export function getJob(db, workspace, id) {
  const row = db
    .prepare('SELECT data FROM jobs WHERE workspace=? AND id=?')
    .get(workspace, id);
  return row && JSON.parse(row.data);
}

export function requireWork(condition, message, status = 422) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

const plans = {
  writing: ['Read brief', 'Write text', 'Attach evidence', 'Review'],
  summary: ['Read source', 'Summarize', 'Attach evidence', 'Review'],
  restart: ['Reproduce', 'Repair', 'Verify', 'Review'],
  report: ['Read ledger', 'Calculate totals', 'Reconcile', 'Review'],
  layout: ['Read floor', 'Check boundaries', 'Check collisions', 'Review'],
};
function draft(db, actor, cmd) {
  const { prompt, employee } = cmd;
  requireWork(
    typeof prompt === 'string' && prompt.trim() && prompt.length <= 1200,
    'Enter a brief up to 1200 characters',
  );
  const proposal = selectedPlan(db, actor, cmd);
  const family =
    proposal?.family ??
    cmd.family ??
    (/layout|floor/i.test(prompt)
      ? 'layout'
      : /budget|report/i.test(prompt)
        ? 'report'
        : /restart|checkpoint/i.test(prompt)
          ? 'restart'
          : 'writing');
  requireWork(
    typeof family === 'string' && Object.hasOwn(plans, family),
    'Unknown task type',
  );
  requireWork(
    isText({ family }) || !cmd.provider || cmd.provider === 'local',
    'Choose writing or summary to use a remote model',
  );
  const generation = {};
  if (isText({ family })) {
    const provider = providers().find(
      (p) => p.id === (cmd.provider ?? 'local'),
    );
    requireWork(provider, 'Unknown provider');
    requireWork(
      !provider.paid || provider.enabled,
      'Paid provider disabled',
      403,
    );
    generation.provider = provider.id;
    generation.model = provider.model;
    if (family === 'summary') {
      requireWork(
        typeof cmd.source === 'string' &&
          cmd.source.trim() &&
          cmd.source.length <= 3000,
        'Supply a source of 1–3000 characters',
      );
      generation.source = cmd.source;
    }
  }
  const owner = checkedProfile(employee);
  let layout;
  if (family === 'layout' && cmd.layout !== undefined) {
    const { width, height, tiles } = cmd.layout ?? {};
    requireWork(
      Number.isInteger(width) &&
        Number.isInteger(height) &&
        Array.isArray(tiles) &&
        tiles.length <= 1024,
      'Supply integer dimensions and up to 1024 coordinates',
    );
    layout = {
      width,
      height,
      tiles: tiles.map((tile) => {
        requireWork(
          Number.isInteger(tile?.x) && Number.isInteger(tile?.y),
          'Supply integer tile coordinates',
        );
        return { x: tile.x, y: tile.y };
      }),
    };
  }
  const reviewer = employee === 'arthur' ? 'nora' : 'arthur';
  const context = recall(db, actor.workspace, employee, prompt).map(
    (n) => n.id,
  );
  const skill = skills(db, actor.workspace, employee).find(
    (s) => s.name === family + ' preflight',
  );
  return {
    id: randomUUID(),
    employee,
    prompt,
    family,
    status: 'draft',
    revision: 0,
    reviewer,
    ...generation,
    proposal,
    focus: owner.focus,
    context,
    skill,
    events: [],
    blocker: null,
    quality: null,
    artifact: null,
    layout,
    steps: plans[family].map((name) => ({ name, done: false })),
  };
}

const allowed = {
  draft: ['approve', 'handoff', 'archive'],
  blocked: ['fixture', 'meeting', 'archive'],
  review: ['review', 'handoff', 'revise', 'archive'],
  verified: ['accept', 'archive'],
  accepted: ['ship', 'archive'],
};

function reviewNote(cmd, required = true) {
  const note = cmd.note ?? '';
  requireWork(
    typeof note === 'string' &&
      (!required || note.trim()) &&
      note.length <= 512 &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(note),
    'Provide a note up to 512 characters',
  );
  return note.trim();
}

function apply(db, actor, cmd, tools) {
  const { workspace } = actor;
  requireWork(actor.role === 'manager', 'Manager access required', 403);
  const job =
    cmd.action === 'draft'
      ? draft(db, actor, cmd)
      : getJob(db, workspace, cmd.id);
  requireWork(job, 'Order not found', 404);
  const scope = [db, workspace, job.employee, job.id];
  let detail = job.focus;
  const paid = isText(job) && job.provider !== 'local';
  job.usage ??= paid ? quote(job.provider, messages(job)) : localUsage(job);
  job.difficulty =
    job.family === 'restart'
      ? 'moderate'
      : job.layout?.tiles.length > 256
        ? 'moderate'
        : 'small';
  if (cmd.action !== 'draft') {
    requireWork(
      job.revision === cmd.expectedRevision,
      'Refresh the order',
      409,
    );
    requireWork(
      allowed[job.status]?.includes(cmd.action),
      'Action unavailable',
      409,
    );
  }
  switch (cmd.action) {
    case 'handoff': {
      const owner = checkedProfile(cmd.to);
      const field = job.status === 'draft' ? 'employee' : 'reviewer';
      const from = job[field];
      requireWork(
        from !== cmd.to && job.employee !== cmd.to,
        'Choose a different employee',
      );
      const note = reviewNote(cmd);
      detail = from + ' → ' + cmd.to + ' · ' + note;
      job.handoffs ??= [];
      requireWork(
        job.handoffs.length < 16,
        'Handoff limit reached. Create a new order.',
      );
      job.handoffs.push({
        from,
        to: cmd.to,
        field,
        note,
        actor: actor.id,
        at: new Date().toISOString(),
      });
      job[field] = cmd.to;
      if (field === 'employee') {
        job.focus = owner.focus;
        job.context = recall(db, workspace, cmd.to, job.prompt).map(
          (n) => n.id,
        );
        job.skill = skills(db, workspace, cmd.to).find(
          (s) => s.name === job.family + ' preflight',
        );
        job.proposal = null;
        if (job.employee === job.reviewer)
          job.reviewer = job.employee === 'arthur' ? 'nora' : 'arthur';
        if (paid) job.usage = quote(job.provider, messages(job));
      }
      remember(db, workspace, cmd.to, job.id, 'handoff', detail, 0.95);
      if (field === 'reviewer')
        remember(db, workspace, from, job.id, 'handoff', detail, 0.85);
      break;
    }
    case 'revise': {
      requireWork(isText(job), 'Only written deliverables support revisions');
      const note = reviewNote(cmd);
      job.versions ??= [];
      requireWork(
        job.versions.length < 6,
        'Six revisions retained. Create a new order.',
      );
      job.versions.push({
        artifact: job.artifact,
        usage: job.usage,
        reviewer: job.reviewer,
        note,
        at: new Date().toISOString(),
      });
      job.feedback = note;
      job.artifact = null;
      job.status = 'draft';
      job.steps.forEach((s) => (s.done = false));
      job.usage = paid ? quote(job.provider, messages(job)) : localUsage(job);
      detail = 'Changes requested · ' + note;
      reflect(...scope, 'Draft returned', note);
      break;
    }
    case 'approve': {
      if (
        job.skill &&
        !skills(db, workspace, job.employee).some((s) => s.id === job.skill.id)
      )
        job.skill = null;
      if (isText(job)) {
        requireWork(tools.stage, 'Asynchronous executor required', 503);
        requireWork(
          !db
            .prepare(
              "SELECT 1 FROM jobs WHERE json_extract(data,'$.status')='working' LIMIT 1",
            )
            .get(),
          'Generation in progress. Try again shortly.',
          429,
        );
        const request = randomUUID();
        if (paid) authorize(job, cmd, messages(job), budget(db, workspace));
        reserve(db, workspace, job.id, request, job.usage.estimatedMicros);
        job.status = 'working';
        job.usage = {
          ...job.usage,
          attemptId: request,
          reservedMicros: job.usage.estimatedMicros,
          providerRequestId: paid ? null : request,
          reconciliation: 'pending',
        };
        job.steps[0].done = true;
        job.leaseUntil = Date.now() + 120000;
        detail = 'Approved for text generation';
        tools.stage(job);
        break;
      }
      requireWork(tools.execute, 'Executor unavailable', 503);
      const request = 'local:' + job.id + ':' + job.revision;
      reserve(db, workspace, job.id, request, 0);
      const start = performance.now();
      const result = tools.execute(job);
      settle(db, workspace, request, 0);
      job.usage = localUsage(job, request);
      job.usage.durationMs = Number((performance.now() - start).toFixed(3));
      if (result.blocker) {
        job.status = 'blocked';
        detail = job.blocker = result.blocker;
        reflect(
          ...scope,
          detail,
          result.correction || 'Choose fixture before restart',
        );
      } else {
        job.artifact = result.artifact;
        detail = result.detail;
        job.status = 'review';
        job.steps.slice(0, 3).forEach((s) => (s.done = true));
      }
      break;
    }
    case 'meeting':
      requireWork(!job.meeting, 'Decision already recorded', 409);
      job.meeting = [
        job.employee + ': ' + job.blocker,
        job.reviewer + ': ' + job.steps[2].name,
        'Donna: ' +
          (job.family === 'restart'
            ? 'Manager selects a save.'
            : 'Archive and correct the source.'),
      ];
      detail = job.meeting.join(' · ');
      break;
    case 'fixture':
      requireWork(job.family === 'restart', 'No save required');
      job.fixture = 'checkpoint-v1';
      job.status = 'draft';
      job.blocker = null;
      detail = 'Bundled checkpoint selected. Approve to rerun.';
      break;
    case 'review':
      requireWork(tools.verify?.(job), 'Review failed');
      job.review = {
        note: reviewNote(cmd, false),
        actor: actor.id,
        reviewer: job.reviewer,
        digest: job.artifact.digest,
        at: new Date().toISOString(),
      };
      remember(
        db,
        workspace,
        job.reviewer,
        job.id,
        'review',
        job.review.note || 'Integrity checked by manager',
        0.85,
      );
      job.steps[3].done = true;
      job.status = 'verified';
      const checks = job.artifact.manifest.checks;
      job.quality = Math.floor(
        (100 * checks.filter((c) => c.pass).length) / checks.length,
      );
      detail = isText(job)
        ? 'Manager reviewed text. Checks cover document integrity only.'
        : job.reviewer + ' verified the artifact';
      break;
    case 'accept':
      job.status = 'accepted';
      db.prepare('INSERT INTO accepted VALUES(?,?)').run(workspace, job.id);
      learn(...scope, job.family + ' preflight');
      detail = 'Accepted for local release';
      break;
    case 'ship':
      requireWork(tools.verify?.(job), 'Release check failed');
      job.status = 'shipped';
      job.release = {
        target: 'local',
        digest: job.artifact.digest,
        at: new Date().toISOString(),
        actor: actor.id,
      };
      detail = 'Released to the local shelf';
      break;
    case 'archive':
      job.status = 'archived';
      detail = 'Archived';
      break;
  }
  job.events.push({
    kind: cmd.action,
    detail,
    usage: cmd.action === 'approve' ? job.usage : undefined,
    actor: actor.id,
    at: new Date().toISOString(),
  });
  job.revision++;
  remember(...scope, 'event', detail);
  db.prepare('INSERT OR REPLACE INTO jobs VALUES(?,?,?)').run(
    workspace,
    job.id,
    JSON.stringify(job),
  );
  return job;
}

import { createHash } from 'node:crypto';
import { retire } from './memory.mjs';
export function checkedProfile(employee) {
  requireWork(typeof employee === 'string', 'Choose an employee');
  try {
    return profile(employee);
  } catch {
    requireWork(false, 'Unknown employee');
  }
}

export function run(db, actor, cmd, tools = {}) {
  const { workspace, id, role } = actor;
  requireWork(
    role === 'manager' && id && workspace,
    'Manager access required',
    403,
  );
  requireWork(cmd && typeof cmd.action === 'string', 'Expected command', 400);
  const key = cmd.idempotencyKey;
  requireWork(
    typeof key === 'string' && key.trim() && key.length <= 160,
    'Missing or invalid idempotency key',
  );
  if (cmd.action !== 'draft')
    requireWork(typeof cmd.id === 'string', 'Missing order or skill ID');
  const digest = createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try {
    const seen = db
      .prepare(
        'SELECT digest,job FROM commands WHERE workspace=? AND actor=? AND key=?',
      )
      .get(workspace, id, key);
    let result;
    if (seen) {
      requireWork(
        seen.digest === digest,
        'Key reused with different command',
        409,
      );
      result = seen.job ? getJob(db, workspace, seen.job) : null;
    } else {
      if (cmd.action === 'cap') {
        const b = budget(db, workspace);
        requireWork(
          cmd.expectedLimit === b.limitMicros,
          'Refresh the budget',
          409,
        );
        requireWork(
          Number.isSafeInteger(cmd.amount) &&
            cmd.amount >= b.reservedMicros + b.settledMicros &&
            cmd.amount <= 1e12,
          'Invalid planning cap',
        );
        db.prepare('INSERT OR REPLACE INTO caps VALUES(?,?)').run(
          workspace,
          cmd.amount,
        );
        result = null;
      } else if (cmd.action === 'retire') {
        checkedProfile(cmd.employee);
        requireWork(
          retire(db, workspace, cmd.employee, cmd.id),
          'Skill not found',
          404,
        );
        result = null;
      } else result = apply(db, actor, cmd, tools);
      db.prepare('INSERT INTO commands VALUES(?,?,?,?,?)').run(
        workspace,
        id,
        key,
        digest,
        result?.id ?? null,
      );
    }
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function recover(db) {
  const rows = db
    .prepare(
      "SELECT workspace,data FROM jobs WHERE json_extract(data,'$.status')='working' AND json_extract(data,'$.leaseUntil')<=?",
    )
    .all(Date.now());
  for (const { workspace, data } of rows) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const job = JSON.parse(data);
      if (getJob(db, workspace, job.id)?.revision === job.revision) {
        job.status = 'blocked';
        job.leaseUntil = null;
        job.blocker = 'Generation interrupted. No automatic retry.';
        job.revision++;
        if (job.provider === 'local') {
          settle(db, workspace, job.usage.providerRequestId, 0);
          job.usage = {
            ...job.usage,
            reconciliation: 'settled',
            settledMicros: 0,
          };
        }
        job.events.push({
          kind: 'blocked',
          detail: job.blocker,
          at: new Date().toISOString(),
          usage: job.usage,
        });
        db.prepare('UPDATE jobs SET data=? WHERE workspace=? AND id=?').run(
          JSON.stringify(job),
          workspace,
          job.id,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}

export function state(db, workspace, employee) {
  const owner = checkedProfile(employee);
  const jobs = db
    .prepare(
      "SELECT data FROM jobs WHERE workspace=? AND (json_extract(data,'$.status')='blocked' OR rowid IN (SELECT rowid FROM jobs WHERE workspace=? ORDER BY rowid DESC LIMIT 100)) ORDER BY rowid DESC",
    )
    .all(workspace, workspace)
    .map((r) => {
      const { layout, ...job } = JSON.parse(r.data);
      if (job.versions)
        job.versions = job.versions.map(({ artifact, ...v }, index) => ({
          ...v,
          digest: artifact.digest,
          url: '/api/work/artifact/' + job.id + '?version=' + (index + 1),
        }));
      return job;
    });
  return {
    jobs,
    providers: providers(),
    budget: budget(db, workspace),
    memory: recall(db, workspace, employee),
    skills: skills(db, workspace, employee),
    profile: owner,
  };
}

export async function dispatch(db, actor, cmd, tools, generator = write) {
  let started = false;
  const job = run(db, actor, cmd, {
    ...tools,
    stage: () => {
      started = true;
    },
  });
  if (!started) return job;
  const start = performance.now();
  const paid = job.provider !== 'local';
  let artifact, receipt;
  try {
    const result = paid
      ? await sendPaid(job, messages(job))
      : await generator(job);
    receipt = result.receipt;
    artifact = textArtifact(job, result.text);
  } catch {}
  const workspace = actor.workspace;
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = getJob(db, workspace, job.id);
    requireWork(
      current?.revision === job.revision && current.status === 'working',
      'Stale generation',
      409,
    );
    if (paid && receipt) {
      try {
        recordReceipt(
          db,
          job.provider,
          receipt.providerRequestId,
          job.usage.attemptId,
        );
      } catch (error) {
        if (error.errcode !== 1555 && error.errcode !== 2067) throw error;
        receipt = null;
        artifact = null;
      }
    }
    if (!paid || receipt) {
      settle(db, workspace, job.usage.attemptId, receipt?.settledMicros ?? 0);
      job.usage = {
        ...job.usage,
        settledMicros: 0,
        ...receipt,
        reservedMicros: 0,
        reconciliation: 'settled',
      };
    }
    job.usage.durationMs = Math.round(performance.now() - start);
    const detail = artifact
      ? 'Text ready for manager review'
      : paid
        ? receipt
          ? 'Provider returned no usable text. Usage recorded.'
          : 'Provider charge unknown. Reconcile before another attempt.'
        : 'Local generation failed. Verify model setup.';
    job.status = artifact ? 'review' : 'blocked';
    job.leaseUntil = null;
    job.revision++;
    if (artifact) {
      job.artifact = artifact;
      job.steps[1].done = job.steps[2].done = true;
    } else {
      job.blocker = detail;
      reflect(
        db,
        workspace,
        job.employee,
        job.id,
        detail,
        paid
          ? 'Inspect the billing receipt'
          : 'Check the local model and redraft',
      );
    }
    job.events.push({
      kind: job.status,
      actor: actor.id,
      at: new Date().toISOString(),
      detail,
      usage: job.usage,
    });
    remember(db, workspace, job.employee, job.id, 'event', detail);
    db.prepare('UPDATE jobs SET data=? WHERE workspace=? AND id=?').run(
      JSON.stringify(job),
      workspace,
      job.id,
    );
    db.exec('COMMIT');
    return job;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
