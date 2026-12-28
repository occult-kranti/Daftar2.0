import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { drain } from './cron.mjs';

const env = {
  DAFTAR_ORIGIN: 'https://office.example.test',
  DAFTAR_QUEUE_KEY: 'mock-tick-only',
};
const result = (worked, more = {}) => Response.json({ worked, ...more });

test('no public endpoint and no sends to non-origin URLs or without a secret', async () => {
  assert.equal((await worker.fetch()).status, 404);
  let sends = 0;
  for (const source of [
    undefined,
    'http://office.test',
    'https://u:p@office.test',
    'https://office.test/?q',
    'https://office.test/#',
    'https://office.test/path',
    'https://office.test/../',
  ]) {
    const summary = await drain(
      { ...env, DAFTAR_ORIGIN: source },
      () => sends++,
    );
    assert.equal(summary.failed, 1);
  }
  await drain({ ...env, DAFTAR_QUEUE_KEY: '' }, () => sends++);
  assert.equal(sends, 0);
});
test('two sequential lanes, twelve ticks maximum, fixed headers and a 127 second cutoff', async (t) => {
  let concurrent = 0,
    peak = 0;
  const requests = [];
  const timeout = t.mock.method(
    AbortSignal,
    'timeout',
    () => new AbortController().signal,
  );
  const summary = await drain(
    { ...env, DAFTAR_ORIGIN: env.DAFTAR_ORIGIN + '/' },
    async (url, opts) => {
      requests.push({ url, opts });
      peak = Math.max(peak, ++concurrent);
      await new Promise((resolve) => setImmediate(resolve));
      concurrent--;
      return result(true);
    },
  );
  assert.equal(peak, 2);
  assert.equal(requests.length, 12);
  assert.equal(summary.worked, 12);
  for (const { url, opts } of requests) {
    assert.equal(url, env.DAFTAR_ORIGIN + '/api/director/tick');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.method, 'POST');
    assert.equal(opts.body, '{}');
    assert.ok(opts.signal instanceof AbortSignal);
    assert.deepEqual(opts.headers, {
      'Content-Type': 'application/json',
      'x-daftar-service': '1',
      'x-daftar-queue-key': env.DAFTAR_QUEUE_KEY,
    });
  }
  assert.deepEqual(
    timeout.mock.calls.map((c) => c.arguments[0]),
    Array(12).fill(127000),
  );
});
test('slow requests leave room for the full timeout before the four-minute deadline', async () => {
  let now = 0;
  const summary = await drain(
    env,
    async () => {
      await Promise.resolve();
      now = 109000;
      return result(true);
    },
    () => now,
  );
  assert.equal(summary.worked, 2);
  assert.equal(summary.calls, 2);
});
test('empty queue stops both lanes; terminal task outcomes count separately', async () => {
  const replies = [
    result(false, { waiting: true }),
    result(false, { blocked: true }),
    result(false),
    result(false),
  ];
  const summary = await drain(env, async () => replies.shift());
  assert.deepEqual(summary, {
    calls: 4,
    worked: 0,
    idle: 2,
    blocked: 1,
    waiting: 1,
    failed: 0,
  });
});
test('ambiguous responses, timeouts and redirects stop without retry', async () => {
  for (const send of [
    async () => {
      throw new DOMException('timeout', 'TimeoutError');
    },
    async () => new Response('', { status: 503 }),
    async () => Response.redirect('https://other.test'),
    async () => new Response('<html>'),
    async () => Response.json({ worked: 'true' }),
  ]) {
    const summary = await drain(env, send);
    assert.equal(summary.calls, 2);
    assert.equal(summary.failed, 2);
  }
});
test('scheduled handler records only safe counts and never echoes a response or exception', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls === 1) throw Error(env.DAFTAR_QUEUE_KEY);
    return result(false, { owner: 'private', message: 'private delivery' });
  });
  const summary = await worker.scheduled({}, env);
  assert.deepEqual(summary, {
    calls: 2,
    worked: 0,
    idle: 1,
    waiting: 0,
    blocked: 0,
    failed: 1,
  });
  assert.deepEqual(
    log.mock.calls.map((c) => c.arguments),
    [[JSON.stringify(summary)]],
  );
});
