import { theme } from '../themes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { database } from './d1-testkit.mjs';
import { web } from './web.mjs';
const origin = 'https://office.test';
const secret = '1a'.repeat(32);
test('scheduled pulse permits only the first correctly signed request in a minute, including concurrent requests', async (t) => {
  const env = { DB: database(), DAFTAR_PULSE_KEY: secret };
  t.after(() => env.DB.close());
  const minute = Math.floor(Date.now() / 60000);
  const call = (key = secret, stamp = minute, headers = {}) =>
    web(
      new Request(origin + '/api/director/pulse', {
        method: 'POST',
        headers: {
          'x-daftar-minute': String(stamp),
          'x-daftar-signature': createHmac('sha256', key)
            .update('daftar/office/tick/v1/' + stamp)
            .digest('hex'),
          ...headers,
        },
      }),
      env,
      {},
    );
  assert.equal((await call('wrong')).status, 403);
  assert.equal((await call(secret, minute - 3)).status, 403);
  assert.equal((await call(secret, minute, { origin })).status, 403);
  const results = await Promise.all([call(), call()]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 403]);
  assert.equal((await call()).status, 403);
});
test('public lobby never exposes the manager, payment or callback routes to a guest', async () => {
  const process = (path) =>
    web(
      new Request(origin + path),
      { OPENAI_API_KEY: 'mock-site-key', DAFTAR_INBOX: 'boss@example.test' },
      {},
    );
  const lobby = await process('/?theme=classic');
  assert.equal(lobby.status, 200);
  assert.match(await lobby.text(), /signin-with-chatgpt/);
  for (const p of [
    '/api/director/home',
    '/api/director/backup',
    '/api/director/pins',
    '/api/director/commits',
    '/api/director/envList',
    '/api/director/envSave',
    '/api/director/envPush',
    '/my-studio',
    '/api/studio/turn',
  ])
    assert.equal((await process(p)).status, 403);
  assert.equal((await process('/callback')).status, 404);
});
test('an approved 12 × 5 job completes from signed pulses alone across all five roles plus Donna', async (t) => {
  const env = {
    DB: database(),
    DAFTAR_PULSE_KEY: secret,
    DAFTAR_INBOX: 'owner@example.test',
    DAFTAR_VAULT_KEY: '44'.repeat(32),
    OPENAI_API_KEY: 'owner-mock',
  };
  const original = Date.now;
  let now = original();
  t.after(() => {
    env.DB.close();
    Date.now = original;
  });
  Date.now = () => now;
  let count = 0;
  const remote = async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(opts.headers.Authorization, 'Bearer owner-mock');
    return Response.json({
      output: [
        {
          content: [{ type: 'output_text', text: 'Handoff ' + ++count + '.' }],
        },
      ],
      usage: { input_tokens: 42, output_tokens: 3 },
    });
  };
  const call = async (op, data = {}) => {
    const r = await web(
      new Request(origin + '/api/director/' + op, {
        method: 'POST',
        headers: {
          origin,
          'Content-Type': 'application/json',
          'oai-authenticated-user-id': 'manager',
          'oai-authenticated-user-email': env.DAFTAR_INBOX,
        },
        body: JSON.stringify(data),
      }),
      env,
      {},
      null,
      remote,
    );
    assert.equal(r.status, 200, op);
    return r.json();
  };
  const home = await call('home');
  assert.equal(home.config.account.bootstrapOpenai, true);
  const projectId = home.catalog[0].projectId,
    id = crypto.randomUUID();
  const spec = {
    projectId,
    id,
    brief: 'Write a project plan.',
    provider: 'openai',
    format: 'md',
    agents: ['daisy', 'arthur', 'henry', 'inez', 'nora'],
    phases: 12,
    rounds: 5,
    consent: true,
  };
  await call('settings', { limit: 360 });
  assert.equal((await call('queue', spec)).total, 360);
  // No manager requests or context waitUntil until all handoffs and delivery finish.
  for (let i = 0; i < 91; i++) {
    now += 60000;
    const minute = Math.floor(now / 60000);
    const signature = createHmac('sha256', secret)
      .update('daftar/office/tick/v1/' + minute)
      .digest('hex');
    const r = await web(
      new Request(origin + '/api/director/pulse', {
        method: 'POST',
        headers: {
          'x-daftar-minute': String(minute),
          'x-daftar-signature': signature,
        },
      }),
      env,
      {},
      null,
      remote,
    );
    assert.equal(r.status, 200);
  }
  const job = await call('job', { id, projectId });
  assert.equal(job.state, 'done');
  assert.equal(job.handoffs.length, 360);
  assert.equal(job.output, 'Handoff 360.');
  assert.equal(count, 360);
  assert.equal((await call('home')).config.used, 360);
  for (const employee of [...spec.agents, 'donna']) {
    const data = await call('board', { employee, projectId });
    assert.equal(data.version, 1);
    assert.equal(
      data.board.items[0].text,
      job.handoffs.findLast((h) => h.employee === employee).text,
    );
  }
});

const appAssets = {
  'index.html': [
    'text/html;charset=utf-8',
    btoa(
      '<head><meta name="daftar-worker" content="3"></head><body><script type="module" src="./main.js"></script></body>',
    ),
    false,
  ],
};
const entry = (path, member = false, method = 'GET') =>
  web(
    new Request(origin + path, {
      method,
      headers: member
        ? { 'oai-authenticated-user-id': 'synthetic-member' }
        : {},
    }),
    {},
    appAssets,
  );

test('Atlas links directly to the canvas and guest mode never activates the account client', async () => {
  for (const member of [false, true]) {
    for (const path of [
      '/',
      '/index.html',
      '/?theme=unknown',
      '/?theme=atlas',
      '/index.html?theme=atlas',
      '/guest?theme=atlas',
      '/guest',
      '/guest?theme=classic',
    ]) {
      const response = await entry(path, member);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.has('location'), false);
      const html = await response.text();
      assert.match(html, /src="\.\/main\.js"/);
      assert.doesNotMatch(html, /Try Engineer Atlas|signin-with-chatgpt/);
      assert.ok(html.includes('name="daftar-default-theme" content="atlas"'));
      const account = member && !path.startsWith('/guest');
      assert.equal(html.includes('name="daftar-worker"'), account);
      assert.equal(html.includes('name="daftar-guest"'), !account);
    }
  }
  const head = await entry('/?theme=atlas', false, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await entry('/api/director/home?theme=atlas')).status, 403);
});

test('anonymous Classic remains a lobby with sign-in, device and Atlas links', async () => {
  for (const path of ['/?theme=classic', '/index.html?theme=classic']) {
    const html = await (await entry(path)).text();
    assert.ok(
      html.includes(
        'href="/signin-with-chatgpt?returnTo=%2F%3Ftheme%3Dclassic"',
      ),
    );
    assert.ok(html.includes('href="/guest?theme=classic"'));
    assert.ok(html.includes('href="/?theme=atlas"'));
    assert.ok(!html.includes('daftar-worker'));
    assert.match(
      await (await entry(path, true)).text(),
      /name="daftar-worker"/,
    );
  }
});
test('the hosted default wins over stale preferences and still allows explicit Classic links', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
  const storage = { getItem: () => 'classic' };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
  });
  const hosted = {
    querySelector: (s) =>
      s === 'meta[name="daftar-default-theme"][content="atlas"]',
  };
  const portable = { querySelector: () => null };
  assert.equal(theme('', hosted), 'atlas');
  assert.equal(theme('?theme=classic', hosted), 'classic');
  assert.equal(theme('', portable), 'classic');
  assert.equal(theme('?theme=atlas', portable), 'atlas');
  storage.getItem = () => 'atlas';
  assert.equal(theme('', portable), 'atlas');
  assert.equal(theme('?theme=classic', portable), 'classic');
});
