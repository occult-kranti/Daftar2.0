import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { handle } from './index.mjs';

assert.ok(
  process.env.DAFTAR_GGUF_PATH,
  'Set DAFTAR_GGUF_PATH to verified local Qwen weights',
);
process.env.DAFTAR_WORK_DB = ':memory:';
const actor = { workspace: 'synthetic', id: 'test', role: 'manager' };
const server = createServer((req, res) => handle(req, res, actor));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const root = 'http://127.0.0.1:' + server.address().port + '/api/work/';
  async function post(path, data) {
    const response = await fetch(root + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    return body;
  }
  const input = {
    employee: 'daisy',
    prompt:
      'Fix restart so a second run preserves the last checkpoint in the bundled save fixture.',
  };
  const start = performance.now();
  const { plan } = await post('plan', input);
  console.log({
    model: plan.model,
    family: plan.family,
    steps: plan.steps,
    durationMs: Math.round(performance.now() - start),
  });
  const repeat = performance.now();
  const second = await post('plan', input);
  assert.equal(second.plan.cached, true);
  assert.deepEqual(second.plan.steps, plan.steps);
  console.log({
    cachedMs: Math.round(performance.now() - repeat),
    costDeltaUSD: 0,
  });
  assert.equal(plan.family, 'restart');
  assert.equal(plan.steps.length, 3);
  assert.match(plan.steps.join(' '), /checkpoint/i);
  assert.equal(plan.estimatedMicros, 0);
  assert.equal((await (await fetch(root + 'state')).json()).jobs.length, 0);
  const { job } = await post('command', {
    ...input,
    action: 'draft',
    idempotencyKey: 'test',
    planId: plan.id,
  });
  assert.equal(job.status, 'draft');
  assert.equal(job.artifact, null);
  assert.deepEqual(job.proposal.steps, plan.steps);
  console.log('Draft awaits manager approval. No tool executed.');
} finally {
  server.close();
}
