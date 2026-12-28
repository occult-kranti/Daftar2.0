import test from 'node:test';
import assert from 'node:assert/strict';
import { open, remember } from './memory.mjs';
import { setup, run, state } from './workflow.mjs';
import { propose } from './planner.mjs';
import { toolsFor } from './tools.mjs';

const actor = { workspace: 'office', role: 'manager', id: 'manager' };
const input = { employee: 'daisy', prompt: 'The second run eats my save' };
const draft = { ...input, action: 'draft', idempotencyKey: 'draft' };
const weights = {
  details: { format: 'gguf' },
  model_info: { 'general.architecture': 'llama' },
};
const response = {
  family: 'restart',
  steps: ['Reproduce save loss', 'Keep the save', 'Replay twice'],
};
function prepare(t, output = response, info = weights) {
  delete process.env.DAFTAR_GGUF_PATH;
  const db = open();
  setup(db);
  const calls = [];
  process.env.DAFTAR_OLLAMA_MODEL = 'example:1b';
  t.after(() => {
    db.close();
    delete process.env.DAFTAR_OLLAMA_MODEL;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/show')) return Response.json(info);
    return Response.json({
      done: true,
      message: { content: JSON.stringify(output) },
    });
  });
  return { db, calls };
}

test('model is opt-in, manager only, and local weights required', async (t) => {
  const { db, calls } = prepare(t, response, {
    ...weights,
    remote_host: 'host',
  });
  await assert.rejects(
    propose(db, { ...actor, role: 'viewer' }, input),
    /Manager/,
  );
  await assert.rejects(propose(db, actor, input), /GGUF/);
  process.env.DAFTAR_OLLAMA_MODEL = 'remote:cloud';
  await assert.rejects(propose(db, actor, input), /Install/);
  delete process.env.DAFTAR_OLLAMA_MODEL;
  await assert.rejects(propose(db, actor, input), /Install/);
  assert.equal(calls.length, 1);
});

test('proposals are scoped and cannot execute directly', async (t) => {
  const { db, calls } = prepare(t);
  remember(db, 'other', 'daisy', 'j', 'event', 'secret');
  remember(db, 'office', 'arthur', 'j', 'event', 'secret');
  remember(db, 'office', 'daisy', 'j', 'event', 'recoverable');
  const plan = await propose(db, actor, input);
  assert.equal(calls[1].url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(calls[1].options.redirect, 'error');
  assert.match(calls[1].options.body, /recoverable/);
  assert.doesNotMatch(calls[1].options.body, /secret/);
  assert.equal(plan.estimatedMicros, 0);
  assert.equal(state(db, 'office', 'daisy').jobs.length, 0);
  const cmd = { ...draft, planId: plan.id };
  assert.throws(() => run(db, { ...actor, id: 'another' }, cmd), /unavailable/);
  assert.throws(
    () => run(db, actor, { ...cmd, prompt: 'budget report' }),
    /changed/,
  );
  const job = run(db, actor, cmd);
  assert.equal(job.status, 'draft');
  assert.equal(job.artifact, null);
  assert.deepEqual(job.proposal.steps, response.steps);
  const result = run(
    db,
    actor,
    {
      id: job.id,
      action: 'approve',
      expectedRevision: 1,
      idempotencyKey: 'approval',
    },
    toolsFor(db, actor.workspace),
  );
  assert.equal(result.status, 'blocked');
  assert.match(result.blocker, /Missing/);
});

test('reject additional tool fields', async (t) => {
  const { db } = prepare(t, { ...response, command: 'start' });
  await assert.rejects(propose(db, actor, input), /invalid plan/);
});

test('manual tasks remain advisory even if the brief contains a keyword', async (t) => {
  const { db } = prepare(t, { ...response, family: 'manual' });
  const brief = { ...input, prompt: 'Publish my report' };
  const plan = await propose(db, actor, brief);
  assert.throws(
    () => run(db, actor, { ...draft, ...brief, planId: plan.id }),
    /Manual/,
  );
});

test('reject punctuation-only steps observed with small models', async (t) => {
  const { db } = prepare(t, { family: 'restart', steps: ['],', '}'] });
  await assert.rejects(propose(db, actor, input), /invalid plan/);
});
test('short cache reuses only scoped, equivalent evidence, with fresh IDs', async (t) => {
  const { db, calls } = prepare(t);
  const a = await propose(db, actor, input),
    b = await propose(db, actor, input);
  assert.notEqual(a.id, b.id);
  assert.equal(b.cached, true);
  assert.equal(calls.filter((c) => c.url.endsWith('/chat')).length, 1);
  remember(db, actor.workspace, 'daisy', 'job', 'event', 'updated');
  assert.equal((await propose(db, actor, input)).cached, false);
  assert.equal(
    (await propose(db, { ...actor, id: 'other' }, input)).cached,
    false,
  );
});
import { activePlan } from './planner.mjs';
test('planning activity is scoped and clears at completion', async (t) => {
  const { db } = prepare(t);
  const inFlight = propose(db, actor, input);
  assert.equal(activePlan(actor.workspace).employee, 'daisy');
  assert.equal(activePlan('other'), null);
  await inFlight;
  assert.equal(activePlan(actor.workspace), null);
});
