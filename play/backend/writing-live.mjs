import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { handle } from './index.mjs';
import { randomUUID } from 'node:crypto';

process.env.DAFTAR_WORK_DB = ':memory:';
const actor = { workspace: 'synthetic', id: 'test', role: 'manager' };
const server = createServer((req, res) => handle(req, res, actor));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port + '/api/work/';
async function command(action, options) {
  const res = await fetch(url + 'command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, idempotencyKey: randomUUID(), ...options }),
  });
  const payload = await res.json();
  assert.equal(res.status, 200, payload.error);
  return payload.job;
}
try {
  for (const task of [
    {
      family: 'summary',
      prompt: 'Write one short sentence about the pilot results.',
      source:
        'The team tested 12 levels. The pilot found two issues. No player data was collected.',
    },
    {
      family: 'writing',
      prompt: 'Write a short welcoming two sentence note to new game testers.',
    },
  ]) {
    let job = await command('draft', { ...task, employee: 'inez' });
    assert.equal(job.status, 'draft');
    const start = performance.now();
    job = await command('approve', {
      id: job.id,
      expectedRevision: job.revision,
    });
    assert.equal(job.status, 'review', job.blocker);
    const artifact = await (await fetch(url + 'artifact/' + job.id)).json();
    console.log(
      job.family,
      artifact.text,
      Math.round(performance.now() - start),
      'ms',
    );
    assert.equal(artifact.text, job.artifact.text);
    assert.equal(job.usage.settledMicros, 0);
    if (job.family === 'summary') assert.match(artifact.text, /12|twelve/i);
    job = await command('revise', {
      id: job.id,
      expectedRevision: job.revision,
      note: 'Make the tone more concise.',
    });
    const prior = await fetch(url + 'artifact/' + job.id + '?version=1');
    assert.equal(prior.status, 200);
    assert.equal((await prior.json()).digest, artifact.digest);
    assert.equal(
      (await fetch(url + 'artifact/' + job.id + '?version=2')).status,
      404,
    );
  }
} finally {
  server.close();
}
