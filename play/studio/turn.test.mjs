import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once, EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { handleTurn, createTurnHandler } from './turn.mjs';
import { runPanel } from './engine.mjs';

const manager = { id: 'manager', workspace: 'local', role: 'manager' };
const sample = {
  employee: 'daisy',
  system: 'Keep the scope.',
  user: 'Build a checklist.',
};
const headers = { 'Content-Type': 'application/json' };
const post = (body = sample) => ({
  method: 'POST',
  body: JSON.stringify(body),
  headers,
});
const path = '/api/studio/turn';

async function server(t, handler) {
  const app = createServer(async (req, res) => {
    const actor =
      req.headers['x-role'] === 'none'
        ? null
        : { ...manager, role: req.headers['x-role'] || 'manager' };
    if (!(await handler(req, res, actor))) {
      res.writeHead(404);
      res.end('other route');
    }
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => {
    app.close();
    app.closeAllConnections();
  });
  const url = 'http://127.0.0.1:' + app.address().port;
  return (options = post(), route = path) => fetch(url + route, options);
}

test('route is exact, POST only and manager-only', async (t) => {
  const call = await server(t, handleTurn);
  const outside = await call({}, path + '/other');
  assert.equal(await outside.text(), 'other route');
  const get = await call({});
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  for (const role of ['viewer', 'none']) {
    const result = await call({
      ...post(),
      headers: { ...headers, 'x-role': role },
    });
    assert.equal(result.status, 403);
    assert.match((await result.json()).error, /Manager/);
  }
});

test('reject malformed input, excess bytes, extra control fields and oversized context before inference', async (t) => {
  let generated = 0;
  const call = await server(
    t,
    createTurnHandler(() => {
      generated++;
      return 'bad';
    }),
  );
  for (const [options, code] of [
    [{ ...post(), headers: { 'Content-Type': 'text/plain' } }, 415],
    [{ ...post(), body: '{' }, 400],
    [post({}), 422],
    [post({ ...sample, employee: 'outsider' }), 422],
    [post({ ...sample, employee: 'constructor' }), 422],
    [post({ ...sample, user: '   ' }), 422],
    [post({ ...sample, user: 'a'.repeat(9000) }), 422],
    [post({ ...sample, provider: 'external' }), 422],
    [post({ ...sample, user: 'a'.repeat(32768) }), 413],
  ]) {
    const res = await call(options);
    assert.equal(res.status, code);
    assert.equal(typeof (await res.json()).error, 'string');
  }
  assert.equal(generated, 0);
});

test('panel and local endpoint agree on all prompt and receipt fields', async (t) => {
  const calls = [];
  const call = await server(
    t,
    createTurnHandler(async (prompt, signal) => {
      assert.ok(signal instanceof AbortSignal);
      calls.push(prompt);
      return 'Local response ' + calls.length;
    }),
  );
  const panel = await runPanel({
    brief: 'Prepare an outline.',
    agents: ['henry', 'arthur'],
    rounds: 2,
    generate: async ({ signal, ...input }) => {
      const res = await call({ ...post(input), signal });
      assert.equal(res.status, 200);
      assert.match(res.headers.get('cache-control'), /no-store/);
      return (await res.json()).text;
    },
  });
  assert.equal(panel.text, 'Local response 6');
  assert.equal(calls.length, 6);
  assert.deepEqual(Object.keys(calls[0]).sort(), ['system', 'user']);
  assert.match(calls[2].user, /Local response 2/);
});

test('only one model call runs and completion releases the slot', async (t) => {
  const started = Promise.withResolvers(),
    pending = Promise.withResolvers();
  let calls = 0;
  const call = await server(
    t,
    createTurnHandler(async () => {
      calls++;
      started.resolve();
      return pending.promise;
    }),
  );
  const first = call();
  await started.promise;
  assert.equal((await call()).status, 429);
  assert.equal(calls, 1);
  pending.resolve('ready');
  assert.deepEqual(await (await first).json(), { text: 'ready' });
  assert.equal((await call()).status, 200);
  assert.equal(calls, 2);
});

test('client disconnect aborts local work and discards late output', async (t) => {
  const started = Promise.withResolvers(),
    pending = Promise.withResolvers();
  const call = await server(
    t,
    createTurnHandler((prompt, signal) => {
      started.resolve(signal);
      return pending.promise;
    }),
  );
  const ctl = new AbortController();
  const response = call({ ...post(), signal: ctl.signal });
  const child = await started.promise;
  const cancelled = once(child, 'abort', { signal: AbortSignal.timeout(2500) });
  ctl.abort();
  await assert.rejects(response, { name: 'AbortError' });
  await cancelled;
  assert.ok(child.aborted);
  assert.equal((await call()).status, 429);
  pending.resolve('late');
});

test('inactive CPU adapter errors do not expose implementation details', async (t) => {
  const call = await server(
    t,
    createTurnHandler(({ user }) => {
      if (user === 'empty') return '';
      if (user === 'large') return 'z'.repeat(32769);
      throw Error(user);
    }),
  );
  for (const [user, status] of [
    ['empty', 502],
    ['large', 502],
    ['Prompt too large', 422],
    ['Truncated generation', 502],
    ['private-local-path', 503],
  ]) {
    const res = await call(post({ ...sample, user }));
    assert.equal(res.status, status);
    assert.doesNotMatch((await res.json()).error, /private-local-path/);
  }
});

function simulate(handler) {
  const req = Object.assign(new PassThrough(), {
    method: 'POST',
    url: path,
    headers: { 'content-type': 'application/json' },
  });
  const res = Object.assign(new EventEmitter(), {
    setHeader() {},
    end(bytes) {
      this.body = JSON.parse(bytes);
      this.writableEnded = true;
    },
  });
  const done = handler(req, res, manager);
  return { req, res, done };
}
test('a stalled request stops at its upload deadline', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { res, done } = simulate(createTurnHandler(() => assert.fail()));
  t.mock.timers.tick(10000);
  assert.equal(await done, true);
  assert.equal(res.statusCode, 408);
});

test('chunked bodies are bounded even without Content-Length', async () => {
  const { req, res, done } = simulate(createTurnHandler(() => assert.fail()));
  req.write(Buffer.alloc(30000));
  req.end(Buffer.alloc(3000));
  assert.equal(await done, true);
  assert.equal(res.statusCode, 413);
});

test('inference cannot hold the HTTP request beyond 120 seconds', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const started = Promise.withResolvers();
  const { req, res, done } = simulate(
    createTurnHandler((input, signal) => {
      started.resolve(signal);
      return new Promise(() => {});
    }),
  );
  req.end(JSON.stringify(sample));
  const signal = await started.promise;
  t.mock.timers.tick(119999);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(await done, true);
  assert.equal(res.statusCode, 504);
  assert.equal(signal.aborted, true);
});
