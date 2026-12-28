import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../studio/site-worker.mjs';
import { blank, newCard } from '../studio/board.js';
import { boardStatement, readBoard, tick } from './queue.mjs';
import { database } from './d1-testkit.mjs';

const origin = 'https://office.test';
const people = ['daisy', 'arthur', 'henry', 'inez', 'nora'];
const spec = (projectId, options = {}) => ({
  projectId,
  id: crypto.randomUUID(),
  agents: ['daisy', 'arthur'],
  brief: 'Write a concise operating memo.',
  provider: 'openai',
  consent: true,
  phases: 1,
  rounds: 1,
  format: 'md',
  ...options,
});
function note(text) {
  const board = blank();
  board.items.push(newCard(board, text));
  return board;
}

// Requests go through the Site entry point and its real provider adapters.
// Neither real credentials nor a network connection are involved.
function office(t, overrides = {}) {
  const DB = database();
  t.after(() => DB.close());
  const env = {
    DB,
    DAFTAR_DAILY_TURNS: '400',
    OPENAI_API_KEY: 'mock-openai',
    ANTHROPIC_API_KEY: 'mock-anthropic',
    ...overrides,
  };
  const calls = [];
  const remote = async (url, init) => {
    const body = JSON.parse(init.body);
    const anthropic = url === 'https://api.anthropic.com/v1/messages';
    assert.ok(anthropic || url === 'https://api.openai.com/v1/responses');
    const user = anthropic ? body.messages[0].content : body.input;
    const system = anthropic ? body.system : body.instructions;
    calls.push({ provider: anthropic ? 'anthropic' : 'openai', user, system });
    const text =
      'Receipt number ' +
      calls.length +
      '. The release owner checks the saved plan.';
    const usage = { input_tokens: 100, output_tokens: 20 };
    return Response.json(
      anthropic
        ? { content: [{ type: 'text', text }], usage }
        : { output: [{ content: [{ type: 'output_text', text }] }], usage },
    );
  };
  async function api(operation, data = {}, options = {}) {
    const {
      owner = 'manager',
      service = false,
      status = 200,
      headers = {},
      ctx,
      send = remote,
    } = options;
    const path = operation.startsWith('/')
      ? operation
      : '/api/director/' + operation;
    const request = new Request(origin + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(service
          ? { 'x-daftar-service': '1' }
          : {
              origin,
              ...(owner ? { 'oai-authenticated-user-id': owner } : {}),
            }),
        ...headers,
      },
      body: JSON.stringify(data),
    });
    const response = await route(request, env, {}, send, ctx);
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      operation + ' — ' + (result.error || response.status),
    );
    assert.match(response.headers.get('cache-control'), /no-store/);
    return result;
  }
  const first = async (owner = 'manager') =>
    (await api('home', {}, { owner })).catalog[0];
  return { api, first, env, DB, calls };
}

test('D1 shim rolls back an entire failed batch and returns the affected-row count', async (t) => {
  const { DB } = office(t);
  const add = DB.prepare('INSERT INTO panel_usage VALUES(?,?)').bind(
    'example',
    1,
  );
  await assert.rejects(DB.batch([add, add]), /UNIQUE/);
  assert.equal(await DB.prepare('SELECT * FROM panel_usage').first(), null);
  assert.equal((await add.run()).meta.changes, 1);
  assert.equal(
    (await DB.prepare("UPDATE panel_usage SET calls=2 WHERE day='other'").run())
      .meta.changes,
    0,
  );
  assert.equal(
    await DB.prepare('SELECT calls FROM panel_usage').first('calls'),
    1,
  );
});

test('360 mixed-provider turns advance once each and deliver the latest six employee receipts', async (t) => {
  const { api, first, DB, calls } = office(t);
  const { projectId } = await first();
  await api('saveBoard', {
    projectId,
    employee: 'inez',
    board: note('Research source context'),
    version: 0,
  });
  const goals = Array.from({ length: 12 }, (_, i) => 'Checkpoint ' + (i + 1));
  const task = spec(projectId, {
    agents: people,
    provider: 'mixed',
    phases: 12,
    rounds: 5,
    goals,
    notes: true,
  });
  const order = await api('queue', task);
  assert.equal(order.total, 360);
  assert.deepEqual(await api('queue', task), order);
  await api('queue', { ...task, brief: 'Different scope' }, { status: 409 });
  const key = { projectId, id: task.id };
  const start = performance.now();
  for (let i = 0; i < 360; i++) {
    assert.deepEqual(
      await api('advance', key),
      { worked: true },
      'turn ' + (i + 1),
    );
    assert.equal(calls.length, i + 1);
    const call = calls[i],
      index = i % 6;
    assert.equal(call.provider, index === 5 ? 'openai' : 'anthropic');
    assert.ok(
      call.user.includes('Current phase goal: ' + goals[Math.floor(i / 30)]),
    );
    assert.equal(call.user.includes('Research source context'), index === 3);
    assert.ok(call.user.length + call.system.length <= 9000);
    if (index === 5) assert.ok(call.user.includes('Receipt number ' + i + '.'));
  }
  t.diagnostic(
    '360 mock turns including worker routing and in-memory SQL ' +
      Math.round(performance.now() - start) +
      ' ms',
  );
  assert.deepEqual(await api('advance', key), { worked: true });
  assert.deepEqual(await api('advance', key), { worked: false });
  const job = await api('job', key);
  assert.equal(job.state, 'done');
  assert.equal(job.cursor, 360);
  assert.ok(job.output.startsWith('Receipt number 360.'));
  assert.equal(job.handoffs.length, 360);
  assert.equal(job.pinned, 1);
  for (const [i, h] of job.handoffs.entries()) {
    assert.equal(h.employee, [...people, 'donna'][i % 6]);
    assert.equal(h.phase, 1 + Math.floor(i / 30));
    assert.equal(h.round, 1 + (Math.floor(i / 6) % 5));
    assert.equal(h.step, i);
    assert.equal(JSON.parse(h.usage).output_tokens, 20);
  }
  for (const h of job.handoffs.slice(-6)) {
    const { board, version } = await readBoard(DB, projectId, h.employee);
    assert.equal(board.items.at(-1).text, h.text);
    assert.equal(version, h.employee === 'inez' ? 2 : 1);
  }
  assert.equal((await api('home')).config.used, 360);
});

test('service probe is isolated and repeatable, while tick can only advance existing work', async (t) => {
  const { api, first, calls } = office(t);
  const { projectId } = await first();
  const task = spec(projectId, { provider: 'report' });
  await api('queue', task);
  const service = { service: true };
  for (let i = 0; i < 2; i++) {
    const result = await api('probe', {}, service);
    assert.deepEqual(result, { state: 'done', version: 1, hasNote: true });
  }
  const home = await api('home');
  assert.equal(home.jobs.length, 1);
  assert.equal(home.jobs[0].cursor, 0);
  for (const op of ['home', 'queue', 'job', 'messages'])
    await api(op, task, { ...service, status: 403 });
  await api('probe', {}, { ...service, headers: { origin }, status: 403 });
  assert.deepEqual(await api('tick', {}, service), { worked: true });
  assert.deepEqual(await api('tick', {}, service), { worked: true });
  assert.deepEqual(await api('tick', {}, service), { worked: false });
  assert.equal((await api('job', task)).state, 'done');
  assert.equal(calls.length, 0);
});

test('identity and origin isolate companies, projects, tasks, notes, messages and reports', async (t) => {
  const { api, first, calls } = office(t);
  const alice = await first();
  const bob = await first('bob');
  assert.notEqual(alice.projectId, bob.projectId);
  await api('home', {}, { owner: null, status: 403 });
  await api(
    'home',
    {},
    { headers: { origin: 'https://other.test' }, status: 403 },
  );
  await api(
    'project',
    { company: alice.id, name: 'Private' },
    { owner: 'bob', status: 403 },
  );
  const company = await api('company', {
    name: 'Orchard',
    ceo: 'Mira',
    title: 'Launch',
  });
  const project = await api('project', { company: company.id, name: 'QA' });
  await api('rename', {
    projectId: project.projectId,
    name: 'Studio',
    ceo: 'Rae',
    title: 'Review',
  });
  const task = spec(project.projectId, { brief: 'Private manager memo' });
  await api('queue', task);
  for (const op of [
    'job',
    'advance',
    'cancel',
    'resume',
    'board',
    'saveBoard',
    'messages',
    'chat',
    'rename',
    'queue',
  ]) {
    await api(op, task, { owner: 'bob', status: 404 });
  }
  await api(
    'job',
    { ...task, projectId: bob.projectId },
    { owner: 'bob', status: 404 },
  );
  const home = await api('home', {}, { owner: 'bob' });
  assert.equal(home.catalog.length, 1);
  assert.deepEqual(home.jobs, []);
  const reply = await api(
    'chat',
    { projectId: bob.projectId, provider: 'office', text: 'Project status' },
    { owner: 'bob' },
  );
  assert.doesNotMatch(reply.reply, /Studio · Rae|Private manager memo/);
  assert.equal(calls.length, 0);
});

test('Donna portfolio chat uses scoped history, requires consent and never queues a job', async (t) => {
  const { api, first, calls } = office(t);
  const { projectId } = await first();
  const base = { projectId, provider: 'openai', text: 'Review project status' };
  await api('chat', base, { status: 403 });
  await api(
    'chat',
    { ...base, consent: true, text: 'x'.repeat(3001) },
    { status: 400 },
  );
  assert.equal(calls.length, 0);
  const local = await api('chat', { ...base, provider: 'office' });
  assert.match(local.reply, /Studio operations/);
  assert.equal(calls.length, 0);
  const { reply } = await api('chat', {
    ...base,
    consent: true,
    text: 'Please advise.',
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].user, /manager: Review project status/);
  assert.match(calls[0].system, /Donna/);
  const { messages } = await api('messages', { projectId });
  assert.deepEqual(
    messages.map((m) => m.role),
    ['manager', 'donna', 'manager', 'donna'],
  );
  assert.equal(messages.at(-1).text, reply);
  assert.deepEqual((await api('home')).jobs, []);
});

test('quota is atomic across channels, counts ambiguous calls and rejects disabled providers', async (t) => {
  const { api, first, calls, env } = office(t, { DAFTAR_DAILY_TURNS: '2' });
  const { projectId } = await first();
  const turn = {
    employee: 'donna',
    system: 'Use evidence.',
    user: 'Report.',
    provider: 'openai',
    consent: true,
  };
  await api('/api/studio/turn', { ...turn, consent: false }, { status: 403 });
  await api(
    '/api/studio/turn',
    { ...turn, user: 'x'.repeat(9001) },
    { status: 422 },
  );
  assert.equal((await api('home')).config.used, 0);
  await api('/api/studio/turn', turn, {
    status: 502,
    send: async () => {
      throw Error('missing response');
    },
  });
  const task = spec(projectId);
  await api('queue', task);
  assert.deepEqual(await api('advance', task), { worked: true });
  assert.deepEqual(await api('advance', task), {
    worked: false,
    waiting: true,
  });
  await api(
    'chat',
    { projectId, text: 'Any risk?', provider: 'openai', consent: true },
    { status: 429 },
  );
  assert.equal((await api('home')).config.used, 2);
  assert.equal(calls.length, 1);
  assert.match((await api('job', task)).issue, /limit/);
  assert.equal((await api('job', task)).state, 'waiting');
  assert.deepEqual(await api('advance', task), { worked: false });
  await env.DB.prepare('UPDATE missions SET expires=0 WHERE id=?')
    .bind(task.id)
    .run();
  await env.DB.prepare('DELETE FROM panel_usage').run();
  assert.deepEqual(await api('advance', task), { worked: true });
  assert.equal((await api('job', task)).cursor, 2);
  const isolated = office(t, { DAFTAR_DAILY_TURNS: '1001' });
  const home = await isolated.api('home');
  assert.equal(home.config.limit, 0);
  assert.deepEqual(home.config.providers, []);
  await isolated.api('queue', spec(home.catalog[0].projectId), { status: 403 });
});

test('queue and board validation rejects out-of-contract writes without model calls', async (t) => {
  const { api, first, calls } = office(t);
  const { projectId } = await first();
  for (const options of [
    { agents: ['daisy'] },
    { agents: ['arthur', 'arthur'] },
    { agents: ['donna', 'nora'] },
    { phases: 13 },
    { phases: 0 },
    { rounds: 1.2 },
    { rounds: 6 },
    { brief: 'b'.repeat(4001) },
    { format: '../file' },
    { goals: ['g'.repeat(241)] },
  ]) {
    await api('queue', spec(projectId, options), { status: 400 });
  }
  await api('queue', spec(projectId, { consent: false }), { status: 403 });
  await api('queue', spec(projectId), {
    status: 413,
    headers: { 'content-length': '1000001' },
  });
  const save = { projectId, employee: 'daisy', version: 0 };
  await api('saveBoard', { ...save, board: { version: 1 } }, { status: 400 });
  await api(
    'saveBoard',
    { ...save, board: note('x'.repeat(800000)) },
    { status: 400 },
  );
  await api(
    'saveBoard',
    { ...save, version: -1, board: blank() },
    { status: 400 },
  );
  assert.deepEqual(await api('board', save), { board: null, version: 0 });
  assert.equal((await api('home')).jobs.length, 0);
  assert.equal(calls.length, 0);
});

test('optimistic board writes and a worker pin race preserve the entire prior snapshot', async (t) => {
  const { api, first, DB, calls } = office(t);
  const { projectId } = await first();
  const save = {
    projectId,
    employee: 'daisy',
    version: 0,
    board: note('first'),
  };
  assert.deepEqual(await api('saveBoard', save), { version: 1 });
  await api('saveBoard', save, { status: 409 });
  await api('saveBoard', { ...save, version: 1, board: note('second') });
  await api('saveBoard', { ...save, version: 1 }, { status: 409 });
  const task = spec(projectId);
  await api('queue', task);
  for (let i = 0; i < 3; i++) await api('advance', task);
  const batch = DB.batch;
  DB.batch = async (statements) => {
    DB.batch = batch;
    await boardStatement(
      DB,
      projectId,
      'daisy',
      note('edited during delivery'),
      2,
    ).run();
    return batch(statements);
  };
  assert.deepEqual(await api('advance', task), {
    worked: false,
    blocked: true,
  });
  const blocked = await api('job', task);
  assert.equal(blocked.pinned, 0);
  assert.match(blocked.issue, /Board changed/);
  assert.equal((await readBoard(DB, projectId, 'donna')).version, 0);
  assert.equal((await readBoard(DB, projectId, 'arthur')).version, 0);
  await api('resume', task, { status: 400 });
  await api('resume', { ...task, confirm: true });
  await api('advance', task);
  const saved = await readBoard(DB, projectId, 'daisy');
  assert.equal(saved.version, 4);
  assert.deepEqual(
    saved.board.items.map((n) => n.text),
    ['edited during delivery', blocked.handoffs[0].text],
  );
  assert.equal((await api('job', task)).state, 'done');
  assert.equal(calls.length, 3);
});

test('cancellation wins over an active provider response and a second worker cannot lease it', async (t) => {
  const { api, first } = office(t);
  const { projectId } = await first();
  const task = spec(projectId);
  await api('queue', task);
  const started = Promise.withResolvers(),
    response = Promise.withResolvers();
  const pending = api('advance', task, {
    send: () => {
      started.resolve();
      return response.promise;
    },
  });
  await started.promise;
  assert.deepEqual(await api('advance', task), { worked: false });
  await api('cancel', task);
  response.resolve(
    Response.json({
      output: [{ content: [{ type: 'output_text', text: 'late answer' }] }],
    }),
  );
  assert.deepEqual(await pending, { worked: false });
  const cancelled = await api('job', task);
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(cancelled.cursor, 0);
  assert.deepEqual(cancelled.handoffs, []);
  await api('resume', { ...task, confirm: true }, { status: 409 });
  await api('cancel', task, { status: 409 });
  assert.equal((await api('home')).config.used, 1);
});

test('an expired model lease blocks without a replay and resumes from the next unsaved step', async (t) => {
  const { api, first, DB, calls } = office(t);
  const { projectId } = await first();
  const task = spec(projectId);
  await api('queue', task);
  await api('advance', task);
  await DB.prepare(
    "UPDATE missions SET state='running',expires=0,lease='expired' WHERE id=?",
  )
    .bind(task.id)
    .run();
  assert.deepEqual(await api('advance', task), { worked: false });
  assert.equal((await api('job', task)).state, 'blocked');
  assert.equal(calls.length, 1);
  await api('resume', { ...task, confirm: true });
  await api('advance', task);
  const job = await api('job', task);
  assert.equal(job.cursor, 2);
  assert.deepEqual(
    job.handoffs.map((h) => h.employee),
    ['daisy', 'arthur'],
  );
  assert.equal(calls.length, 2);
});

test('invalid final JSON enters review and receives no automatic pin', async (t) => {
  const { api, first, DB, calls } = office(t);
  const { projectId } = await first();
  const task = spec(projectId, { format: 'json' });
  await api('queue', task);
  for (let i = 0; i < 3; i++) await api('advance', task);
  const review = await api('job', task);
  assert.equal(review.state, 'review');
  assert.match(review.issue, /Invalid JSON/);
  assert.equal((await api('advance', task)).worked, false);
  assert.equal((await readBoard(DB, projectId, 'donna')).version, 0);
  assert.equal(calls.length, 3);
  await api('cancel', task);
});

test('one wake runs a bounded set of steps and preserves the queued remainder', async (t) => {
  const { api, first, calls } = office(t);
  const { projectId } = await first(),
    task = spec(projectId, { rounds: 3 });
  const scheduled = [];
  await api('queue', task, {
    ctx: { waitUntil: (work) => scheduled.push(work) },
  });
  assert.equal(scheduled.length, 1);
  await Promise.all(scheduled);
  const job = await api('job', task);
  assert.equal(job.state, 'queued');
  assert.ok(job.cursor > 0 && job.cursor < job.total);
  assert.equal(job.cursor, calls.length);
});

test('Git approval binds the exact target and a failed publication retries without duplicating notes', async (t) => {
  const repo = 'studio/dispatch';
  const { api, first, env, DB, calls } = office(t, {
    DAFTAR_GITHUB_TOKEN: 'placeholder-git-key',
    DAFTAR_GITHUB_REPO: repo,
  });
  const { projectId } = await first();
  const sha = 'a'.repeat(40);
  const reads = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    reads.push([url, options.method]);
    if (url === 'https://api.github.com/repos/' + repo)
      return Response.json({
        id: 7,
        default_branch: 'main',
        private: true,
        full_name: repo,
      });
    if (url === 'https://api.github.com/repos/' + repo + '/git/ref/heads/main')
      return Response.json({
        ref: 'refs/heads/main',
        object: { type: 'commit', sha },
      });
    throw Error('Unexpected Git request');
  });
  const target = await api('repo', { projectId });
  assert.deepEqual(target, { base: 'main', repo, id: 7, private: true, sha });
  const task = spec(projectId, { provider: 'report', target, publish: true });
  await api('queue', task, { status: 409 });
  await api(
    'queue',
    { ...task, approveGit: true, target: { ...target, private: false } },
    { status: 409 },
  );
  await api('queue', { ...task, approveGit: true });
  assert.ok(reads.every(([, method]) => method === 'GET'));
  await api('advance', task);
  const requests = [];
  const receipt = {
    branch: 'daftar/run-' + task.id,
    commit: 'b'.repeat(40),
    url: 'https://example.test/receipt',
  };
  const deliver = () =>
    tick(env, () => assert.fail('unexpected generation'), {
      id: task.id,
      git: async (_, input) => {
        requests.push(input);
        if (requests.length === 1) throw Error('ambiguous Git acknowledgement');
        return receipt;
      },
    });
  assert.deepEqual(await deliver(), { worked: false, blocked: true });
  const blocked = await api('job', task);
  assert.equal(blocked.pinned, 1);
  assert.equal(blocked.state, 'blocked');
  assert.match(blocked.issue, /Branch not confirmed/);
  assert.equal((await readBoard(DB, projectId, 'donna')).version, 1);
  await api('resume', { ...task, confirm: true });
  assert.deepEqual(await deliver(), { worked: true });
  const done = await api('job', task);
  assert.equal(done.state, 'done');
  assert.deepEqual(JSON.parse(done.receipt), receipt);
  assert.deepEqual(requests[1], requests[0]);
  assert.deepEqual(requests[0], {
    id: task.id,
    target,
    files: [{ path: 'delivery.md', content: done.output }],
  });
  assert.equal((await readBoard(DB, projectId, 'donna')).version, 1);
  assert.equal(calls.length, 0);
});

test('two simultaneous provider requests compete for one remaining daily turn', async (t) => {
  const { env } = office(t, { DAFTAR_DAILY_TURNS: '1' });
  const posts = [];
  const invoke = async () => {
    const req = new Request(origin + '/api/studio/turn', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'oai-authenticated-user-id': 'manager',
      },
      body: JSON.stringify({
        provider: 'openai',
        employee: 'donna',
        system: 'Respect the approved scope.',
        user: 'Write a memo.',
        consent: true,
      }),
    });
    return route(req, env, {}, async (url, init) => {
      posts.push(url);
      await new Promise((resolve) => setImmediate(resolve));
      return Response.json({
        output: [
          { content: [{ type: 'output_text', text: 'A single memo.' }] },
        ],
      });
    });
  };
  const responses = await Promise.all([invoke(), invoke()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429]);
  assert.equal(posts.length, 1);
  assert.equal(
    await env.DB.prepare('SELECT calls FROM panel_usage').first('calls'),
    1,
  );
});

test('targeted advance and owner polling cannot recover expired work in another scope', async (t) => {
  const { api, first, DB, calls } = office(t);
  const alice = await first();
  const bob = await first('bob');
  const a = spec(alice.projectId);
  const b = spec(bob.projectId);
  const otherProject = await api('project', {
    company: alice.id,
    name: 'Unrelated',
  });
  const c = spec(otherProject.projectId);
  await api('queue', a);
  await api('queue', b, { owner: 'bob' });
  await api('queue', c);
  await DB.exec("UPDATE missions SET state='running',lease='stale',expires=1");
  const state = (id) =>
    DB.prepare('SELECT state,lease FROM missions WHERE id=?').bind(id).first();
  assert.deepEqual(await api('advance', a), { worked: false });
  assert.equal((await state(a.id)).state, 'blocked');
  await api('job', { ...c, projectId: alice.projectId }, { status: 404 });
  assert.deepEqual(await state(c.id), { state: 'running', lease: 'stale' });
  await api('probe', {}, { service: true });
  assert.deepEqual(await state(b.id), { state: 'running', lease: 'stale' });
  await api('home');
  assert.equal((await state(c.id)).state, 'blocked');
  assert.equal((await state(b.id)).state, 'running');
  const home = await api('home', {}, { owner: 'bob' });
  assert.equal(home.jobs[0].state, 'blocked');
  assert.equal(calls.length, 0);
});

test('expired delivery becomes visible and resumes without duplicate turns or board writes', async (t) => {
  const { api, first, DB, calls } = office(t);
  const { projectId } = await first();
  const task = spec(projectId, { provider: 'report' });
  await api('queue', task);
  await api('advance', task);
  await api('advance', task);
  await DB.prepare(
    "UPDATE missions SET state='delivering',expires=0,lease='lost' WHERE id=?",
  )
    .bind(task.id)
    .run();
  const home = await api('home');
  assert.equal(home.jobs[0].state, 'queued');
  await api('advance', task);
  const job = await api('job', task);
  assert.equal(job.state, 'done');
  assert.equal(job.handoffs.length, 1);
  assert.equal(
    (await api('board', { projectId, employee: 'donna' })).version,
    1,
  );
  assert.equal(calls.length, 0);
});

test('device transcript retains its label, cannot approve tasks and consumes no allowance', async (t) => {
  const { api, first, calls } = office(t);
  const { projectId } = await first();
  const data = {
    projectId,
    provider: 'device',
    text: 'What should we test?',
    deviceReply: 'Check saved games.',
    role: 'donna',
  };
  await api('chat', data, { owner: 'other', status: 404 });
  for (const deviceReply of [null, ' ', {}, 'x'.repeat(32769)])
    await api('chat', { ...data, deviceReply }, { status: 400 });
  assert.deepEqual(await api('chat', data), { reply: data.deviceReply });
  const { messages } = await api('messages', { projectId });
  assert.deepEqual(
    messages.map((m) => m.role),
    ['manager', 'device'],
  );
  assert.equal(messages[1].text, data.deviceReply);
  await api('queue', spec(projectId, { provider: 'device' }), { status: 400 });
  await api('queue', spec(projectId, { provider: 'local' }), { status: 403 });
  const home = await api('home');
  assert.equal(home.config.used, 0);
  assert.deepEqual(home.jobs, []);
  assert.equal(calls.length, 0);
});

test('actual streamed bytes are bounded even without or below declared content length', async (t) => {
  const { api, env, first } = office(t);
  const { projectId } = await first();
  for (const [routeName, limit] of [
    ['/api/director/chat', 1000000],
    ['/api/studio/turn', 60000],
  ]) {
    for (const headers of [{}, { 'content-length': '1' }]) {
      await api(
        routeName,
        {
          projectId,
          provider: 'office',
          text: 'hello',
          padding: '語'.repeat(Math.ceil(limit / 3)),
        },
        { status: 413, headers },
      );
    }
    const request = new Request(origin + routeName, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'oai-authenticated-user-id': 'manager',
      },
      body: new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(new Uint8Array(limit - 3));
          ctrl.enqueue(new Uint8Array(5));
          ctrl.close();
        },
      }),
      duplex: 'half',
    });
    assert.equal((await route(request, env, {})).status, 413);
  }
  assert.deepEqual((await api('messages', { projectId })).messages, []);
  assert.equal((await api('home')).config.used, 0);
});

test('no service impersonation, provider coercion or ambiguous JSON type', async (t) => {
  const { api, calls } = office(t);
  await api('tick', {}, { status: 403 });
  await api('home', {}, { headers: { 'x-daftar-service': '1' }, status: 403 });
  await api(
    'home',
    {},
    { headers: { 'content-type': 'application/json-not-valid' }, status: 405 },
  );
  await api('home', [], { status: 400 });
  await api('/api/director/other/home', {}, { status: 404 });
  const paid = {
    employee: 'donna',
    system: 'Office',
    user: 'Review',
    consent: true,
    provider: 'openai',
  };
  await api(
    '/api/studio/turn',
    { ...paid, provider: ['openai'] },
    { status: 403 },
  );
  await api('/api/studio/turn', paid, {
    headers: { 'x-daftar-service': '1' },
    status: 403,
  });
  assert.equal(calls.length, 0);
  assert.equal((await api('home')).config.used, 0);
});

test('configured local CPU chat and work need no paid grant and cannot enable a paid provider', async (t) => {
  const { director } = await import('./api.mjs');
  const { env, first, api } = office(t);
  const { projectId } = await first();
  const inputs = [];
  const generate = async (input) => {
    inputs.push(input);
    return { text: 'A local response from ' + input.employee + '.' };
  };
  const request = async (op, data, status = 200) => {
    const r = await director(
      new Request(origin + '/api/director/' + op, {
        method: 'POST',
        headers: {
          origin,
          'Content-Type': 'application/json',
          'oai-authenticated-user-id': 'manager',
        },
        body: JSON.stringify(data),
      }),
      env,
      null,
      generate,
      { providers: ['local', 'openai'], limit: 5 },
    );
    assert.equal(r.status, status);
    return r.json();
  };
  const chat = {
    projectId,
    provider: 'local',
    text: 'Welcome the team.',
    consent: false,
  };
  assert.equal(
    (await request('chat', chat)).reply,
    'A local response from donna.',
  );
  const task = spec(projectId, { provider: 'local', consent: false });
  await request('queue', task);
  await request('advance', task);
  await request('chat', { ...chat, provider: 'openai' }, 403);
  await request('queue', { ...task, provider: 'openai' }, 403);
  assert.deepEqual(
    inputs.map((row) => row.provider),
    ['local', 'local'],
  );
  assert.equal((await api('home')).config.used, 0);
});

test('server-side quota remains private when health is called without a signed-in identity', async (t) => {
  const { env } = office(t);
  const response = await route(
    new Request(origin + '/api/studio/health'),
    env,
    {},
  );
  const health = await response.json();
  assert.equal(health.limit, 0);
  assert.deepEqual(health.providers, []);
});
