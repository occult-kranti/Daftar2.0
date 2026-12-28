import { open } from './memory.mjs';
import { setup, run, dispatch, state } from './workflow.mjs';
import { toolsFor } from './tools.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const actor = { role: 'manager', id: 'owner', workspace: 'w' };
const draft = {
  action: 'draft',
  employee: 'inez',
  prompt: 'Write a news bulletin.',
  idempotencyKey: 'create',
};
function cmd(job, action, extra = {}) {
  return {
    action,
    id: job.id,
    expectedRevision: job.revision,
    idempotencyKey: action + job.revision,
    ...extra,
  };
}
test('handoff updates the persisted owner', () => {
  const db = open();
  setup(db);
  const job = run(db, actor, draft);
  const move = cmd(job, 'handoff', {
    to: 'daisy',
    note: 'Check the implementation.',
  });
  run(db, actor, move);
  assert.equal(state(db, 'w', 'daisy').jobs[0].employee, 'daisy');
  db.close();
});

test('review changes retain old text, reapproval and feedback', async () => {
  const db = open();
  setup(db);
  const tools = toolsFor(db, 'w');
  let job = run(db, actor, draft);
  job = run(
    db,
    actor,
    cmd(job, 'handoff', { to: 'arthur', note: 'Check testability.' }),
  );
  assert.equal(job.reviewer, 'nora');
  assert.ok(state(db, 'w', 'arthur').memory.some((n) => n.kind === 'handoff'));
  job = await dispatch(db, actor, cmd(job, 'approve'), tools, async () => ({
    text: 'First version.',
  }));
  assert.throws(
    () =>
      run(
        db,
        actor,
        cmd(job, 'handoff', { to: 'arthur', note: 'Self review' }),
      ),
    /different/,
  );
  job = run(
    db,
    actor,
    cmd(job, 'handoff', { to: 'donna', note: 'Review scope.' }),
  );
  job = run(db, actor, cmd(job, 'revise', { note: 'Name the owner.' }));
  assert.equal(job.versions[0].artifact.text, 'First version.');
  assert.equal(job.status, 'draft');
  assert.equal(job.artifact, null);
  job = await dispatch(db, actor, cmd(job, 'approve'), tools, async (job) => ({
    text: job.feedback,
  }));
  assert.equal(job.artifact.text, 'Name the owner.');
  job = run(
    db,
    actor,
    cmd(job, 'review', { note: 'Owner now stated.' }),
    tools,
  );
  assert.equal(job.review.reviewer, 'donna');
  assert.equal(job.review.digest, job.artifact.digest);
  assert.equal(state(db, 'w', 'donna').profile.department, 'Operations');
  db.close();
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { messages } from './writing.mjs';
test('receipt survives reopen and local notes do not enter remote requests', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'daftar-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'review.sqlite');
  let db = open(path);
  setup(db);
  let job = run(db, actor, draft);
  assert.throws(
    () => run(db, actor, cmd(job, 'handoff', { to: 'henry', note: '\x01' })),
    /note/,
  );
  job = run(
    db,
    actor,
    cmd(job, 'handoff', { to: 'henry', note: 'Project-private observation.' }),
  );
  assert.match(messages(job).user, /Project-private/);
  assert.doesNotMatch(
    messages({ ...job, provider: 'openai' }).user,
    /Project-private/,
  );
  job = await dispatch(db, actor, cmd(job, 'approve'), {}, async () => ({
    text: 'Local document.',
  }));
  const version = job.artifact;
  job = run(db, actor, cmd(job, 'revise', { note: 'Add an answer.' }));
  const content = messages(job).user;
  assert.match(content, /Local document/);
  assert.match(content, /Add an answer/);
  assert.doesNotMatch(
    messages({ ...job, provider: 'anthropic' }).user,
    /Local document/,
  );
  db.close();
  db = open(path);
  setup(db);
  const reopened = state(db, 'w', 'henry');
  assert.equal(reopened.jobs[0].versions[0].digest, version.digest);
  assert.equal(reopened.jobs[0].versions[0].artifact, undefined);
  assert.ok(reopened.memory.some((m) => m.kind === 'reflection'));
  assert.equal(state(db, 'another', 'henry').jobs.length, 0);
  db.close();
});
