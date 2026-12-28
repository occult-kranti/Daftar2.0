import test from 'node:test';
import assert from 'node:assert/strict';
import { write } from './writing.mjs';
test('summary carries the supplied material and returns text', async () => {
  const result = await write(
    { family: 'summary', prompt: 'Condense', source: 'Only 2 orders.' },
    async ({ user }) => {
      assert.match(user, /2 orders/);
      return 'Two orders.';
    },
  );
  assert.equal(result.text, 'Two orders.');
});
import { open } from './memory.mjs';
import { setup, run, dispatch, state } from './workflow.mjs';
import { toolsFor } from './tools.mjs';
const actor = { id: 'a', role: 'manager', workspace: 'w' };
const draft = {
  action: 'draft',
  employee: 'inez',
  prompt: 'Write two sentences',
  idempotencyKey: 'one',
};
test('generation leaves no transaction open and retries are inert', async () => {
  const db = open();
  setup(db);
  const tools = toolsFor(db, 'w');
  const job = run(db, actor, draft);
  const cmd = {
    action: 'approve',
    id: job.id,
    expectedRevision: 1,
    idempotencyKey: 'two',
  };
  let calls = 0;
  const generate = async () => {
    calls++;
    assert.equal(db.isTransaction, false);
    assert.equal(state(db, 'w', 'inez').jobs[0].status, 'working');
    return { text: 'Draft text.' };
  };
  const [result] = await Promise.all([
    dispatch(db, actor, cmd, tools, generate),
    dispatch(db, actor, cmd, tools, generate),
  ]);
  assert.equal(calls, 1);
  assert.equal(result.status, 'review');
  assert.ok(tools.verify(result));
  result.artifact.text = 'tampered';
  assert.equal(tools.verify(result), false);
  db.close();
});
import { recover } from './workflow.mjs';
test('summary source and expired lease', () => {
  const db = open();
  setup(db);
  assert.throws(
    () => run(db, actor, { ...draft, family: 'summary' }),
    /source/,
  );
  const job = run(db, actor, draft);
  const cmd = {
    action: 'approve',
    id: job.id,
    expectedRevision: 1,
    idempotencyKey: 'two',
  };
  run(db, actor, cmd, { stage: () => {} });
  db.exec("UPDATE jobs SET data=json_set(data,'$.leaseUntil',0)");
  recover(db);
  assert.equal(run(db, actor, cmd).status, 'blocked');
  assert.equal(state(db, 'w', 'inez').budget.pendingCount, 0);
  db.close();
});
test('generation failure is bounded and sanitized', async () => {
  const db = open();
  setup(db);
  const job = run(db, actor, draft);
  const cmd = {
    action: 'approve',
    id: job.id,
    expectedRevision: 1,
    idempotencyKey: 'two',
  };
  const result = await dispatch(db, actor, cmd, {}, async () => {
    throw new Error('secret information');
  });
  assert.equal(result.status, 'blocked');
  assert.doesNotMatch(JSON.stringify(result), /secret information/);
  db.close();
});
