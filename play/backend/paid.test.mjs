import { remoteProviders, payload, cost } from './paid.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
test('paid adapters are opt-in and match each provider accounting convention', () => {
  delete process.env.DAFTAR_ENABLE_PAID;
  assert.equal(
    remoteProviders().some((p) => p.enabled),
    false,
  );
  const text = { system: 'Write', user: 'One sentence' };
  assert.equal(payload('openai', text).body.store, false);
  assert.equal(payload('anthropic', text).body.messages.length, 1);
  assert.equal(
    cost('openai', {
      input_tokens: 2000,
      input_tokens_details: { cached_tokens: 1000 },
      output_tokens: 100,
    }),
    1275,
  );
  assert.equal(
    cost('anthropic', {
      input_tokens: 1000,
      cache_read_input_tokens: 1000,
      output_tokens: 100,
    }),
    1600,
  );
});

import { setup, dispatch, run, state } from './workflow.mjs';
import { open } from './memory.mjs';
const actor = { workspace: 'w', role: 'manager', id: 'mgr' };
function prepare(t, provider) {
  const db = open();
  setup(db);
  const env = {
    DAFTAR_ENABLE_PAID: '1',
    DAFTAR_PAID_LIMIT_MICROS: '100000',
    DAFTAR_MANAGER_TOKEN: 'x'.repeat(32),
    DAFTAR_OPENAI_KEY: 'secret-test',
    DAFTAR_ANTHROPIC_KEY: 'secret-test',
  };
  Object.assign(process.env, env);
  t.after(() => {
    db.close();
    for (const k of Object.keys(env)) delete process.env[k];
  });
  db.exec("INSERT INTO caps VALUES('w',100000)");
  const job = run(db, actor, {
    action: 'draft',
    employee: 'daisy',
    provider,
    family: 'writing',
    prompt: 'Write a postcard.',
    idempotencyKey: 'draft',
  });
  const cmd = {
    id: job.id,
    action: 'approve',
    expectedRevision: 1,
    consent: true,
    quoteId: job.usage.quoteId,
    maxMicros: job.usage.estimatedMicros,
    idempotencyKey: 'approve',
  };
  return { db, cmd };
}
for (const id of ['openai', 'anthropic'])
  test('scoped ' + id + ' mock, retry and receipt', async (t) => {
    const { db, cmd } = prepare(t, id);
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (url, opts) => {
      calls++;
      assert.equal(
        new URL(url).hostname,
        id === 'openai' ? 'api.openai.com' : 'api.anthropic.com',
      );
      assert.equal(opts.redirect, 'error');
      assert.equal(db.isTransaction, false);
      assert.equal(state(db, 'w', 'daisy').budget.pendingCount, 1);
      const item =
        id === 'openai'
          ? {
              status: 'completed',
              output: [
                {
                  type: 'message',
                  content: [{ type: 'output_text', text: 'A postcard.' }],
                },
              ],
            }
          : {
              stop_reason: 'end_turn',
              content: [{ type: 'text', text: 'A postcard.' }],
            };
      return Response.json({
        id: 'msg_001',
        model: JSON.parse(opts.body).model,
        usage: { input_tokens: 100, output_tokens: 20 },
        ...item,
      });
    });
    await assert.rejects(
      dispatch(db, actor, { ...cmd, consent: false }),
      /Confirm/,
    );
    await assert.rejects(
      dispatch(db, { ...actor, role: 'viewer' }, cmd),
      /Manager/,
    );
    const result = await dispatch(db, actor, cmd);
    await dispatch(db, actor, cmd);
    assert.equal(calls, 1);
    assert.equal(result.status, 'review');
    assert.equal(result.usage.settledMicros, id === 'openai' ? 165 : 200);
    assert.doesNotMatch(JSON.stringify(result), /secret-test/);
  });

import { reconcile } from './reconcile.mjs';
for (const mode of ['timeout', 'invalid usage', 'model drift'])
  test(mode + ' retains hold until operator reconciliation', async (t) => {
    const { db, cmd } = prepare(t, 'openai');
    const fetch = t.mock.method(globalThis, 'fetch', async (_, opts) => {
      if (mode === 'timeout') throw new Error('timeout');
      return Response.json({
        id: 'receipt',
        model:
          mode === 'model drift' ? 'unapproved' : JSON.parse(opts.body).model,
        usage: {
          input_tokens: mode === 'invalid usage' ? -1 : 20,
          output_tokens: 6,
        },
      });
    });
    const job = await dispatch(db, actor, cmd);
    assert.equal(job.status, 'blocked');
    assert.equal(job.usage.settledMicros, null);
    assert.equal(state(db, 'w', 'daisy').budget.reservedMicros, cmd.maxMicros);
    await dispatch(db, actor, cmd);
    assert.equal(fetch.mock.callCount(), 1);
    const attempt = job.usage.attemptId;
    assert.throws(() => reconcile(db, 'w', job.id, 'wrong', 'verified', 25));
    reconcile(db, 'w', job.id, attempt, 'verified', 25);
    assert.equal(state(db, 'w', 'daisy').budget.settledMicros, 25);
    assert.throws(() => reconcile(db, 'w', job.id, attempt, 'verified', 25));
  });
test('changed quotes and both caps fail before transport', async (t) => {
  const { db, cmd } = prepare(t, 'anthropic');
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected');
  });
  await assert.rejects(
    dispatch(db, actor, { ...cmd, maxMicros: 1 }),
    /Confirm/,
  );
  await assert.rejects(
    dispatch(db, actor, { ...cmd, quoteId: 'stale' }),
    /Confirm/,
  );
  process.env.DAFTAR_PAID_LIMIT_MICROS = '5';
  await assert.rejects(dispatch(db, actor, cmd), /budget/);
  process.env.DAFTAR_PAID_LIMIT_MICROS = '100000';
  db.exec('UPDATE caps SET amount=1');
  await assert.rejects(dispatch(db, actor, cmd), /budget/);
  db.exec("UPDATE jobs SET data=json_set(data,'$.usage.expiresAt',0)");
  await assert.rejects(dispatch(db, actor, cmd), /expired/);
  assert.equal(fetch.mock.callCount(), 0);
});
test('receipt reuse stays pending', async (t) => {
  const { db, cmd } = prepare(t, 'anthropic');
  db.exec("INSERT INTO remote_receipts VALUES('anthropic','seen','old')");
  t.mock.method(globalThis, 'fetch', async (_, opts) =>
    Response.json({
      model: JSON.parse(opts.body).model,
      id: 'seen',
      usage: { input_tokens: 10, output_tokens: 20 },
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: 'Another order' }],
    }),
  );
  const result = await dispatch(db, actor, cmd);
  assert.equal(result.status, 'blocked');
  assert.equal(result.usage.reconciliation, 'pending');
  assert.equal(result.artifact, null);
});

test('paid revisions require a new quote and never transmit previous text', async (t) => {
  const { db, cmd } = prepare(t, 'openai');
  const fetch = t.mock.method(globalThis, 'fetch', async (_, opts) =>
    Response.json({
      id: 'first',
      model: JSON.parse(opts.body).model,
      usage: { input_tokens: 15, output_tokens: 15 },
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [{ type: 'output_text', text: 'Old postcard.' }],
        },
      ],
    }),
  );
  const result = await dispatch(db, actor, cmd);
  const revised = run(db, actor, {
    id: result.id,
    action: 'revise',
    expectedRevision: result.revision,
    idempotencyKey: 'revision',
    note: 'Add a greeting.',
  });
  assert.notEqual(result.usage.quoteId, revised.usage.quoteId);
  await assert.rejects(
    dispatch(db, actor, {
      ...cmd,
      expectedRevision: revised.revision,
      idempotencyKey: 'another',
    }),
    /Confirm/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});
