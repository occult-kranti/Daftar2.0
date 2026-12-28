import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../studio/site-worker.mjs';
import { database } from './d1-testkit.mjs';
import { accountAccess, githubTransport, reserveTurn } from './vault.mjs';

const origin = 'https://shared.test';
const inbox = 'owner@example.test';
const alice = 'mock-personal-a',
  bob = 'mock-personal-b',
  pat = 'mock-private-pat';
const repo = 'team/notes';
const scheduler = {
  'x-daftar-service': '1',
  'x-daftar-queue-key': 'test-queue',
};
const order = (projectId) => ({
  projectId,
  id: crypto.randomUUID(),
  provider: 'openai',
  consent: true,
  agents: ['daisy', 'nora'],
  format: 'md',
  brief: 'Write a release memo.',
  phases: 1,
  rounds: 1,
});
const chat = (projectId) => ({
  projectId,
  text: 'What is my status?',
  provider: 'openai',
  consent: true,
});
function site(t) {
  const DB = database();
  t.after(() => DB.close());
  const env = {
    DB,
    DAFTAR_PUBLIC: '1',
    DAFTAR_VAULT_KEY: 'cd'.repeat(32),
    DAFTAR_QUEUE_KEY: 'test-queue',
    DAFTAR_INBOX: inbox,
    OPENAI_API_KEY: 'mock-owner-key',
    ANTHROPIC_API_KEY: 'mock-forbidden-key',
    DAFTAR_GITHUB_TOKEN: 'mock-forbidden-pat',
    DAFTAR_GITHUB_REPO: 'other/private',
    DAFTAR_DAILY_TURNS: '3',
  };
  const calls = [];
  async function remote(url, init) {
    calls.push({
      url,
      auth: init.headers.Authorization || init.headers['x-api-key'],
      body: init.body,
    });
    if (url === 'https://api.github.com/repos/' + repo)
      return Response.json({
        default_branch: 'main',
        private: !env.publicRepo,
        full_name: repo,
        id: 42,
      });
    if (url === 'https://api.github.com/repos/' + repo + '/git/ref/heads/main')
      return Response.json({
        ref: 'refs/heads/main',
        object: { type: 'commit', sha: 'a'.repeat(40) },
      });
    if (env.failure)
      return Response.json({ error: { message: alice } }, { status: 401 });
    const text =
      'Here is a release memo for the manager. Check the rollout before enabling the feature.';
    return Response.json(
      url.includes('anthropic.com')
        ? { content: [{ type: 'text', text }] }
        : { output: [{ content: [{ type: 'output_text', text }] }] },
    );
  }
  async function api(user, op, data = {}, status = 200, extra = {}, ctx) {
    const url = origin + (op.startsWith('/') ? op : '/api/director/' + op);
    const headers = {
      'Content-Type': 'application/json',
      ...(user ? { origin, 'oai-authenticated-user-id': user } : {}),
      ...extra,
    };
    const res = await route(
      new Request(url, { method: 'POST', headers, body: JSON.stringify(data) }),
      env,
      {},
      remote,
      ctx,
    );
    const raw = await res.text();
    for (const secret of [
      alice,
      bob,
      pat,
      env.OPENAI_API_KEY,
      env.ANTHROPIC_API_KEY,
      env.DAFTAR_GITHUB_TOKEN,
      env.DAFTAR_VAULT_KEY,
    ])
      assert.equal(raw.includes(secret), false, 'No credentials in responses');
    assert.equal(res.status, status, op + ' ' + raw.slice(0, 120));
    return JSON.parse(raw);
  }
  const first = async (user) => (await api(user, 'home')).catalog[0].projectId;
  const tick = () => api(null, 'tick', {}, 200, scheduler);
  return { env, api, first, calls, tick, db: DB.sqlite };
}
test('public director denies anonymous, cross-origin, legacy studio turns and privileged probes', async (t) => {
  const { api, tick, calls } = site(t);
  for (const op of [
    'home',
    'company',
    'settings',
    'repo',
    'advance',
    'chat',
    'tick',
  ])
    await api(null, op, {}, 403);
  for (const op of [
    'home',
    'settings',
    'dispatch',
    'receipt',
    'delivery',
    'probe',
    'queue',
  ])
    await api(null, op, {}, 403, scheduler);
  for (const extra of [
    { 'x-daftar-queue-key': 'bad' },
    { 'x-daftar-service': '2' },
    { origin },
    { 'oai-authenticated-user-id': 'someone' },
    { 'oai-authenticated-user-email': inbox },
  ])
    await api(null, 'tick', {}, 403, { ...scheduler, ...extra });
  await api('a', 'settings', { openai: alice }, 403, {
    origin: 'https://other.test',
  });
  await api('a', '/api/studio/turn', {}, 403);
  assert.deepEqual((await api('a', '/api/studio/health')).providers, []);
  assert.deepEqual(await tick(), { worked: false });
  assert.equal(calls.length, 0);
});
test('bootstrap pins the first exact trusted email to one ID, overrides and restores only its OpenAI key', async (t) => {
  const { api, first, calls } = site(t);
  const home = async (user, email) =>
    (
      await api(user, 'home', {}, 200, {
        'oai-authenticated-user-email': email,
      })
    ).config;
  assert.deepEqual((await home('wrong', inbox.toUpperCase())).providers, []);
  const owner = await home('a', inbox);
  assert.equal(owner.account.owner, true);
  assert.equal(owner.account.bootstrapOpenai, true);
  assert.deepEqual(owner.providers, ['openai']);
  assert.deepEqual((await home('b', inbox)).providers, []);
  const a = await first('a'),
    b = await first('b');
  await api('b', 'chat', { ...chat(b), owner: 'user:a' }, 403);
  await api('a', 'chat', chat(a));
  assert.equal(
    (await api('a', 'settings', { openai: alice })).account.bootstrapOpenai,
    false,
  );
  await api('a', 'chat', chat(a));
  await api('a', 'settings', { openai: '' });
  await api('a', 'chat', chat(a));
  assert.deepEqual(
    calls.map((x) => x.auth),
    ['Bearer mock-owner-key', 'Bearer ' + alice, 'Bearer mock-owner-key'],
  );
});
test('settings are partial, revocable, encrypted, authenticated to owner and safe to return', async (t) => {
  const { api, env, db } = site(t);
  for (const data of [
    { owner: true },
    { openai: 'bad token' },
    { repo: 'team/../x' },
    { limit: 0 },
    { limit: 361 },
    { limit: 1.5 },
    { limit: '3' },
    { github: null },
  ])
    await api('a', 'settings', data, 400);
  await api('a', 'settings', {
    openai: alice,
    anthropic: bob,
    github: pat,
    repo,
    limit: 360,
  });
  const saved = await api('a', 'settings', { limit: 1 });
  assert.deepEqual(saved.account, {
    openai: true,
    anthropic: true,
    github: true,
    repo,
    limit: 1,
    owner: false,
    bootstrapOpenai: false,
  });
  assert.deepEqual((await api('a', 'home')).config.account, saved.account);
  const record = db
    .prepare('SELECT * FROM director_accounts WHERE owner=?')
    .get('user:a');
  for (const value of [alice, bob, pat, repo])
    assert.equal(JSON.stringify(record).includes(value), false);
  const cleared = await api('a', 'settings', {
    openai: '',
    github: '',
    repo: '',
  });
  assert.deepEqual(cleared.account, {
    ...saved.account,
    openai: false,
    github: false,
    repo: '',
  });
  await api('b', 'home');
  db.prepare('UPDATE director_accounts SET epoch=?,sealed=? WHERE owner=?').run(
    record.epoch,
    record.sealed,
    'user:b',
  );
  await api('b', 'home', {}, 503);
  env.DAFTAR_VAULT_KEY = 'invalid';
  await api('a', 'home', {}, 503);
  await api('c', 'settings', { openai: alice }, 503);
});
test('scheduler and direct chats bill only their owner, sharing a daily cap without leaking project history', async (t) => {
  const { api, first, calls, tick, db } = site(t);
  const a = await first('a'),
    b = await first('b');
  await api('a', 'settings', { openai: alice, limit: 1 });
  await api('b', 'settings', { anthropic: bob, limit: 1 });
  const job = order(a);
  await api('a', 'queue', job);
  await api('b', 'queue', { ...order(b), owner: 'user:a' }, 403);
  await api('b', 'job', job, 404);
  await api('b', 'advance', job, 404);
  await api('b', 'messages', { projectId: a }, 404);
  assert.equal((await tick()).worked, true);
  assert.equal((await tick()).waiting, true);
  await api('a', 'chat', chat(a), 429);
  await api('b', 'chat', { ...chat(b), provider: 'anthropic' });
  assert.deepEqual(
    calls.map((x) => x.auth),
    ['Bearer ' + alice, bob],
  );
  assert.equal(calls[1].body.includes(job.brief), false);
  assert.equal((await api('a', 'home')).config.used, 1);
  assert.equal((await api('b', 'home')).config.used, 1);
  assert.equal(db.prepare('SELECT count(*) n FROM panel_usage').get().n, 0);
  assert.equal((await api('a', 'job', job)).spec.approval, undefined);
});
test('concurrent quota reservations cannot overspend, including ambiguous upstream failures', async (t) => {
  const { api, first, calls, env } = site(t);
  const a = await first('a');
  await api('a', 'settings', { openai: alice, limit: 2 });
  const { scoped } = await accountAccess(env, 'user:a');
  await api('a', 'settings', { limit: 1 });
  const reservations = await Promise.all(
    Array.from({ length: 8 }, () => reserveTurn(scoped)),
  );
  assert.equal(reservations.filter(Boolean).length, 1);
  await api('a', 'settings', { limit: 2 });
  env.failure = true;
  await api('a', 'chat', chat(a), 502);
  await api('a', 'chat', chat(a), 429);
  assert.equal(calls.length, 1);
});
test('key edits invalidate queued consent, including revoke and restore, rotation and stale reservations', async (t) => {
  const { api, first, env, calls, tick } = site(t);
  const a = await first('a');
  await api('a', 'settings', { openai: alice });
  const { scoped } = await accountAccess(env, 'user:a');
  const job = order(a);
  await api('a', 'queue', job);
  await api('a', 'settings', { openai: '' });
  await api('a', 'settings', { openai: alice });
  await assert.rejects(reserveTurn(scoped), /approval changed/);
  assert.equal((await tick()).blocked, true);
  await api('a', 'resume', { ...job, confirm: true });
  assert.equal((await tick()).blocked, true);
  const b = (
    await api('b', 'home', {}, 200, { 'oai-authenticated-user-email': inbox })
  ).catalog[0].projectId;
  await api('b', 'queue', order(b));
  env.OPENAI_API_KEY = 'mock-rotated-owner';
  assert.equal((await tick()).blocked, true);
  assert.equal(calls.length, 0);
});
test('GitHub inspection requires a private repository and delivery cannot use a replacement token', async (t) => {
  const { api, first, env, calls, tick } = site(t);
  const a = await first('a'),
    b = await first('b');
  await api('a', 'settings', { github: pat, repo });
  await api('b', 'repo', { projectId: b }, 403);
  env.publicRepo = true;
  await api('a', 'repo', { projectId: a }, 403);
  env.publicRepo = false;
  const target = await api('a', 'repo', { projectId: a });
  const job = {
    ...order(a),
    provider: 'report',
    publish: true,
    approveGit: true,
    target,
  };
  await api('a', 'queue', job);
  assert.equal((await tick()).worked, true);
  await api('a', 'settings', { github: bob });
  assert.equal((await tick()).blocked, true);
  assert.equal(calls.length, 6);
  assert.ok(calls.every((c) => c.auth === 'Bearer ' + pat));
});

test('GitHub revocation is checked between requests in a single delivery', async (t) => {
  const { api, env } = site(t);
  await api('a', 'settings', { github: pat, repo });
  const { scoped } = await accountAccess(env, 'user:a');
  let requests = 0;
  const send = githubTransport(scoped, async () => {
    requests++;
  });
  await send('https://api.github.com/repos/team/notes', { method: 'GET' });
  await api('a', 'settings', { github: '' });
  await assert.rejects(
    send('https://api.github.com/repos/team/notes/git/refs', {
      method: 'POST',
    }),
    /approval changed/,
  );
  assert.equal(requests, 1);
});
