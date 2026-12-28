import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { database } from './sqlite.mjs';
import { handleDirector, startDirector } from './node.mjs';

function isolated(t) {
  const dir = mkdtempSync(join(tmpdir(), 'daftar-node-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'test.db');
}
async function harness(t) {
  const keys = [
    'DAFTAR_DIRECTOR_DB',
    'DAFTAR_GGUF_PATH',
    'DAFTAR_MANAGER_TOKEN',
    'DAFTAR_VIEWER_TOKEN',
    'DAFTAR_DAILY_TURNS',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'DAFTAR_GITHUB_TOKEN',
    'DAFTAR_GITHUB_REPO',
  ];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  const dir = mkdtempSync(join(tmpdir(), 'daftar-director-'));
  process.env.DAFTAR_DIRECTOR_DB = join(dir, 'api.db');
  const localFetch = globalThis.fetch;
  const server = createServer(async (req, res) => {
    const actor = {
      id: req.headers.person ?? 'test',
      role: req.headers.role ?? 'manager',
      workspace: req.headers.project ?? 'local',
    };
    if (!(await handleDirector(req, res, actor))) {
      res.writeHead(404);
      res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await startDirector()();
    rmSync(dir, { recursive: true, force: true });
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/director/';
  return async (operation, body = {}, headers = {}, expected = 200) => {
    const response = await localFetch(url + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(
      response.status,
      expected,
      operation + ': ' + JSON.stringify(data),
    );
    return data;
  };
}
test('SQLite adapter migrates once and rolls back failed batches', async (t) => {
  const path = isolated(t);
  let db = database(path);
  const add = db.prepare("INSERT INTO panel_usage VALUES('day',?)").bind(1);
  await assert.rejects(db.batch([add, add]), /UNIQUE/);
  assert.equal(await db.prepare('SELECT * FROM panel_usage').first(), null);
  assert.equal((await add.run()).meta.changes, 1);
  assert.equal(
    (await db.prepare('UPDATE panel_usage SET calls=2 WHERE 0').run()).meta
      .changes,
    0,
  );
  db.close();
  db = database(path);
  assert.equal(await db.prepare('SELECT * FROM panel_usage').first('calls'), 1);
  db.close();
});

test('manager scope, body limits and service-route denial', async (t) => {
  const call = await harness(t);
  await call('home', {}, { role: 'viewer' }, 403);
  await call('probe', {}, {}, 404);
  await call('tick', {}, { 'x-daftar-service': '1' }, 404);
  await call('home', {}, { 'x-daftar-service': '1' }, 404);
  await call('home', '{}', { 'Content-Type': 'text/plain' }, 405);
  await call('home', '{', {}, 400);
  await call('home', ' '.repeat(1000001), {}, 413);
  const { catalog } = await call('home');
  const projectId = catalog[0].projectId;
  const other = await call(
    'home',
    {},
    { person: 'other', 'oai-authenticated-user-id': 'test' },
  );
  assert.notEqual(other.catalog[0].projectId, projectId);
  await call('messages', { projectId }, { person: 'other' }, 404);
  await call('messages', { projectId }, { project: 'another' }, 404);
  await call('chat', { projectId, provider: 'office', text: 'Project status' });
  assert.equal((await call('messages', { projectId })).messages.length, 2);
});

test('stopped queue restarts, drains, pins board once and persists', async (t) => {
  const call = await harness(t);
  const { catalog } = await call('home');
  const projectId = catalog[0].projectId;
  const request = { id: crypto.randomUUID(), projectId, provider: 'report' };
  await call('queue', request);
  assert.equal((await call('job', request)).state, 'queued');
  const stop = startDirector();
  assert.equal(stop, startDirector());
  await stop();
  const stopAgain = startDirector();
  let job;
  for (let i = 0; i < 50; i++) {
    job = await call('job', request);
    if (job.state === 'done') break;
    await sleep(50);
  }
  assert.equal(job.state, 'done');
  assert.equal(job.handoffs.length, 1);
  await stopAgain();
  await call('queue', request);
  const board = await call('board', { projectId, employee: 'donna' });
  assert.equal(board.version, 1);
  assert.equal((await call('home')).jobs.length, 1);
});

test('credentials require manager auth, consent and an atomic allowance', async (t) => {
  const call = await harness(t);
  Object.assign(process.env, {
    OPENAI_API_KEY: 'fake-openai',
    ANTHROPIC_API_KEY: 'fake-anthropic',
    DAFTAR_DAILY_TURNS: '1',
    DAFTAR_GITHUB_TOKEN: 'fake-github-token',
    DAFTAR_GITHUB_REPO: 'sample/test',
  });
  const initial = await call('home');
  const projectId = initial.catalog[0].projectId;
  assert.equal(initial.config.git, false);
  assert.deepEqual(initial.config.providers, []);
  const remote = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(opts.redirect, 'error');
    return Response.json({
      output: [{ content: [{ type: 'output_text', text: 'Ready.' }] }],
    });
  });
  const ask = { projectId, provider: 'openai', text: 'Status?', consent: true };
  await call('chat', ask, {}, 403);
  await call('repo', { projectId }, {}, 409);
  process.env.DAFTAR_MANAGER_TOKEN = 'm'.repeat(32);
  const { config } = await call('home');
  assert.equal(config.git, true);
  assert.deepEqual(config.providers, ['openai', 'anthropic']);
  await call('chat', { ...ask, consent: false }, {}, 403);
  assert.equal((await call('chat', ask)).reply, 'Ready.');
  await call('chat', ask, {}, 429);
  assert.equal(remote.mock.callCount(), 1);
  assert.equal((await call('home')).config.used, 1);
});

test('local generation can be selected without paid secrets and errors stay private', async (t) => {
  const call = await harness(t);
  process.env.DAFTAR_GGUF_PATH = '/nonexistent/blocked-model.gguf';
  const { config, catalog } = await call('home');
  assert.deepEqual(config.providers, ['local']);
  const data = await call(
    'chat',
    {
      projectId: catalog[0].projectId,
      provider: 'local',
      consent: true,
      text: 'Hello',
    },
    {},
    503,
  );
  assert.doesNotMatch(data.error, /blocked-model/);
  assert.equal((await call('home')).config.used, 0);
});

test('a paid turn interrupted by restart stays blocked and is not resubmitted', async (t) => {
  const call = await harness(t);
  Object.assign(process.env, {
    OPENAI_API_KEY: 'fake-openai',
    DAFTAR_DAILY_TURNS: '1',
    DAFTAR_MANAGER_TOKEN: 'm'.repeat(32),
  });
  const remote = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected remote request');
  });
  const projectId = (await call('home')).catalog[0].projectId;
  const request = {
    id: crypto.randomUUID(),
    projectId,
    provider: 'openai',
    agents: ['daisy', 'arthur'],
    phases: 1,
    rounds: 1,
    format: 'txt',
    brief: 'Evaluate the recovery procedure.',
    consent: true,
  };
  await call('queue', request);
  const stop = startDirector();
  await stop();
  const db = database(process.env.DAFTAR_DIRECTOR_DB);
  await db
    .prepare(
      "UPDATE missions SET state='running',lease='lost',expires=1 WHERE id=?",
    )
    .bind(request.id)
    .run();
  db.close();
  startDirector();
  let job;
  for (let i = 0; i < 30; i++) {
    job = await call('job', request);
    if (job.state === 'blocked') break;
    await sleep(50);
  }
  assert.equal(job.state, 'blocked');
  assert.equal(job.cursor, 0);
  assert.match(job.issue, /interrupted/);
  assert.equal(remote.mock.callCount(), 0);
});
