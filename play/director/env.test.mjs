import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './d1-testkit.mjs';
import { envRoute } from './env.mjs';
import { example, invalid, customName } from './env-spec.mjs';
const origin = 'https://office.test',
  projectId = crypto.randomUUID(),
  other = crypto.randomUUID();
const cf = {
  name: 'cloudflare',
  id: 'a'.repeat(32),
  token: 'fake-token-only-for-mocked-requests',
};
const supa = {
  name: 'supabase',
  url: 'https://' + 'b'.repeat(20) + '.supabase.co',
  key: 'sb_publishable_fake-example-only-for-mocks',
};
const custom = {
  name: 'PAYMENT_HOOK',
  group: 'Billing',
  value: 'private-sample-never-return',
};
function harness(t) {
  const DB = database();
  t.after(() => DB.close());
  DB.sqlite.exec("INSERT INTO companies VALUES('a','user:u','team','owner',1)");
  for (const id of [projectId, other])
    DB.sqlite.prepare("INSERT INTO projects VALUES(?, 'a',?,1)").run(id, id);
  const env = { DB, DAFTAR_VAULT_KEY: 'a'.repeat(64), DAFTAR_PUBLIC: '1' };
  const calls = [],
    state = { bindings: [], fail: false };
  const remote = async (url, opts) => {
    calls.push({ url, opts });
    if (state.fail) throw Object.assign(Error(cf.token), { status: 401 });
    if (url.includes('supabase.co')) return Response.json({ external: {} });
    const result =
      opts.method === 'PUT'
        ? { type: 'secret_text', name: custom.name }
        : url.endsWith('/settings')
          ? { bindings: state.bindings }
          : [];
    return Response.json({ success: true, result, echo: cf.token });
  };
  async function call(op, data = {}, status = 200, headers = {}) {
    const req = new Request(origin + '/api/director/env' + op, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'oai-authenticated-user-id': 'u',
        ...headers,
      },
      body: JSON.stringify({ projectId, revision: '', ...data }),
    });
    const r = await envRoute(req, env, remote);
    const output = await r.text();
    for (const secret of [cf.token, cf.id, supa.key, supa.url, custom.value])
      assert.ok(!output.includes(secret));
    assert.equal(r.status, status, output);
    assert.match(r.headers.get('cache-control'), /no-store/);
    return JSON.parse(output);
  }
  return { call, DB, calls, state, env };
}
test('owner, origin, public-only, payload cap and operation allowlist', async (t) => {
  const { call, env, calls } = harness(t);
  await call('List', {}, 403, { origin: 'https://different.test' });
  await call('List', {}, 403, { 'oai-authenticated-user-id': '' });
  await call('List', {}, 404, { 'oai-authenticated-user-id': 'other' });
  await call('List', {}, 403, { 'x-daftar-service': '1' });
  await call('List', {}, 405, { 'content-type': 'text/plain' });
  await call('Foo', {}, 404);
  await call('Save', { entry: { ...custom, value: 'é'.repeat(20000) } }, 413);
  await call('Test', { url: 'https://outside.test' }, 400);
  env.DAFTAR_PUBLIC = '0';
  await call('List', {}, 403);
  assert.equal(calls.length, 0);
});
test('only metadata leaves the vault, version guard rejects lost updates and ciphertext transplant', async (t) => {
  const { call, DB, calls } = harness(t);
  const first = await call('Save', { entry: custom });
  assert.deepEqual(first.items, [{ name: custom.name, group: custom.group }]);
  assert.deepEqual((await call('List', { projectId: other })).items, []);
  await call('Save', { entry: cf }, 409);
  const replaced = await call('Save', {
    entry: { ...custom, value: 'changed' },
    revision: first.revision,
  });
  assert.equal(replaced.items.length, 1);
  const row = DB.sqlite.prepare('SELECT * FROM director_connections').get();
  assert.ok(!row.sealed.includes('changed'));
  DB.sqlite
    .prepare('INSERT INTO director_connections VALUES(?,?,?,?)')
    .run(other, row.owner, row.revision, row.sealed);
  await call('List', { projectId: other }, 503);
  const cleared = await call('Remove', {
    name: custom.name,
    revision: replaced.revision,
  });
  assert.deepEqual(cleared.items, []);
  assert.equal(calls.length, 0);
});
test('safe export and reserved name rejection', async (t) => {
  const { call } = harness(t);
  for (const name of [
    'DB',
    'PATH',
    'NODE_OPTIONS',
    'CF_ACCOUNT_ID',
    'GITHUB_TOKEN',
    'DAFTAR_SECRET',
    'OPENAI_API_KEY',
    'VITE_PROMPT',
    'BAD=THING',
    '__proto__',
    'BAD\nEVIL',
    'PUBLIC_KEY',
  ])
    assert.equal(customName(name), false);
  await call('Save', { entry: { ...custom, name: 'DAFTAR_INBOX' } }, 400);
  assert.equal(
    example([supa, cf, custom, { ...custom, name: 'BAD\nEVIL' }]),
    'CLOUDFLARE_ACCOUNT_ID=REPLACE_ME\nCLOUDFLARE_API_TOKEN=REPLACE_ME\nPAYMENT_HOOK=REPLACE_ME\nSUPABASE_PUBLISHABLE_KEY=REPLACE_ME\nSUPABASE_URL=REPLACE_ME\n',
  );
  assert.ok(invalid({ ...custom, value: 'é'.repeat(2050) }));
});
test('temporary access tests use fixed HTTPS paths, fail closed and never persist', async (t) => {
  const { call, calls, state, env } = harness(t);
  env.DAFTAR_CLOUDFLARE_TOKEN = cf.token;
  await call('Test', { name: 'cloudflare' }, 400);
  for (const bad of [
    { ...supa, key: 'service_role' },
    { ...supa, url: supa.url + '.evil.test' },
    { ...supa, url: 'http://127.0.0.1/' },
    { ...cf, id: '../etc' },
    custom,
  ])
    await call('Test', { name: bad.name, temporary: bad }, 400);
  assert.equal(calls.length, 0);
  for (const temporary of [supa, cf])
    await call('Test', { temporary, name: temporary.name });
  assert.equal(calls[0].url, supa.url + '/auth/v1/settings');
  assert.equal(calls[0].opts.headers.apikey, supa.key);
  assert.equal(
    calls[1].url,
    'https://api.cloudflare.com/client/v4/accounts/' +
      cf.id +
      '/workers/scripts',
  );
  assert.ok(
    calls.every((c) => c.opts.redirect === 'error' && c.opts.method === 'GET'),
  );
  state.fail = true;
  await call('Test', { temporary: cf, name: cf.name }, 502);
  assert.deepEqual((await call('List')).items, []);
});
test('Worker push binds ticket to project, credentials, variable, target and typed confirmation', async (t) => {
  const { call, calls } = harness(t);
  const review = {
    cloudflare: cf,
    variable: custom,
    name: custom.name,
    worker: 'my-worker',
  };
  await call('Review', { ...review, worker: '../bad' }, 400);
  await call('Review', { ...review, name: 'OPENAI_API_KEY' }, 400);
  const { ticket, replace } = await call('Review', review);
  assert.equal(replace, false);
  const push = { ...review, ticket, replace, confirm: review.worker };
  await call('Push', { ...push, confirm: 'another' }, 400);
  await call('Push', { ...push, projectId: other }, 409);
  await call('Push', { ...push, variable: { ...custom, value: 'new' } }, 409);
  await call(
    'Push',
    { ...push, cloudflare: { ...cf, id: 'f'.repeat(32) } },
    409,
  );
  await call('Push', { ...push, worker: 'other', confirm: 'other' }, 409);
  assert.equal(calls.length, 1);
  await call('Push', push);
  await call('Push', push, 409);
  assert.equal(calls.filter((c) => c.opts.method === 'PUT').length, 1);
  const last = calls.at(-1);
  assert.equal(
    last.url,
    'https://api.cloudflare.com/client/v4/accounts/' +
      cf.id +
      '/workers/scripts/my-worker/secrets',
  );
  assert.deepEqual(JSON.parse(last.opts.body), {
    name: custom.name,
    type: 'secret_text',
    text: custom.value,
  });
});
test('saved values can be pushed, expired approvals and new binding collisions stop writes', async (t) => {
  const { call, state, DB, calls } = harness(t);
  const saved = await call('Save', { entry: cf });
  const { revision } = await call('Save', {
    entry: custom,
    revision: saved.revision,
  });
  const review = { revision, name: custom.name, worker: 'demo' };
  const push = async () => {
    const { ticket, replace } = await call('Review', review);
    return { ...review, ticket, replace, confirm: 'demo' };
  };
  const expired = await push();
  DB.sqlite.exec('UPDATE director_env_reviews SET expires=1');
  await call('Push', expired, 409);
  const before = await push();
  state.bindings = [{ name: custom.name, type: 'secret_text' }];
  await call('Push', before, 409);
  const replace = await push();
  assert.equal(replace.replace, true);
  await call('Push', replace);
  state.bindings = [{ name: custom.name, type: 'kv_namespace' }];
  await call('Review', review, 409);
  assert.equal(calls.filter((c) => c.opts.method === 'PUT').length, 1);
});
test('a vault change invalidates a pending upload without any external writes', async (t) => {
  const { call, calls } = harness(t);
  const review = {
    name: custom.name,
    worker: 'existing',
    cloudflare: cf,
    variable: custom,
  };
  const { ticket, replace } = await call('Review', review);
  const { revision } = await call('Save', { entry: supa });
  const push = { ...review, ticket, replace, confirm: 'existing' };
  await call('Push', push, 409);
  await call('Push', { ...push, revision }, 409);
  assert.equal(calls.length, 1);
});
test('concurrent saves cannot silently overwrite each other', async (t) => {
  const { call, DB } = harness(t);
  const first = await call('Save', { entry: supa });
  const make = (entry) =>
    envRoute(
      new Request(origin + '/api/director/envSave', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': 'u',
          origin,
        },
        body: JSON.stringify({ projectId, revision: first.revision, entry }),
      }),
      { DB, DAFTAR_PUBLIC: '1', DAFTAR_VAULT_KEY: 'a'.repeat(64) },
      async () => assert.fail('no external calls'),
    );
  const outcomes = await Promise.all([make(cf), make(custom)]);
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409]);
  const { items } = await call('List');
  assert.equal(items.length, 2);
  assert.equal(items[0].name, 'supabase');
});
