// Browser -> production Worker -> isolated D1, with loopback-only provider and Git fixtures.
// Keep a specialist turn open to verify the real poller sees changing states.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { database } from '../director/d1-testkit.mjs';
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const db = database(),
  env = {
    DB: db,
    DAFTAR_VAULT_KEY: 'ed'.repeat(32),
    DAFTAR_QUEUE_KEY: 'mock-queue',
  };
const origin = 'https://atlas.invalid';
const user = {
  'oai-authenticated-user-id': 'member',
  origin,
  'content-type': 'application/json',
};
let turns = [],
  branch = '',
  release;
const delay = new Promise((resolve) => {
  release = resolve;
});
const base = 'a'.repeat(40),
  head = 'b'.repeat(40),
  tree = 'c'.repeat(40),
  update = 'd'.repeat(40);
const ref = (name, sha) =>
  Response.json({ ref: 'refs/heads/' + name, object: { sha, type: 'commit' } });
const savedFetch = globalThis.fetch,
  issues = [];
globalThis.fetch = async (url, options) => {
  if (
    url === 'https://api.openai.com/v1/responses' ||
    url === 'https://api.anthropic.com/v1/messages'
  ) {
    const claude = url.includes('anthropic');
    turns.push(claude ? 'claude' : 'openai');
    if (turns.length === 3) await delay;
    const text = [
      'Review the deployment checklist.',
      'The release checklist is ready for QA.',
      'Rollback and mobile recovery verified.',
      'Release checklist\n\n- Confirm the build on mobile\n- Verify the rollback plan',
    ][turns.length - 1];
    return Response.json(
      claude
        ? { content: [{ type: 'text', text }] }
        : { output: [{ content: [{ type: 'output_text', text }] }] },
    );
  }
  const prefix = 'https://api.github.com/repos/example/qa';
  if (url.startsWith(prefix)) {
    const path = url.slice(prefix.length);
    if (path === '')
      return Response.json({
        full_name: 'example/qa',
        id: 123,
        private: true,
        default_branch: 'main',
      });
    if (path === '/git/ref/heads/main') return ref('main', base);
    if (path.startsWith('/git/ref/heads/daftar/run-'))
      return Response.json({}, { status: 404 });
    if (path === '/git/commits/' + base)
      return Response.json({ sha: base, tree: { sha: tree } });
    if (path === '/git/trees/' + tree)
      return Response.json({ sha: tree, tree: [] });
    if (path === '/git/trees') return Response.json({ sha: update });
    if (path === '/git/commits')
      return Response.json({
        sha: head,
        tree: { sha: update },
        parents: [{ sha: base }],
      });
    if (path === '/git/refs') {
      branch = JSON.parse(options.body).ref.slice('refs/heads/'.length);
      return ref(branch, head);
    }
  }
  issues.push('Unrecognized external request');
  throw Error('External requests disabled');
};
const { default: worker } = await import('../../dist/web/server/index.js');
const bg = [];
const handle = (req) =>
  worker.fetch(req, env, {
    waitUntil(p) {
      bg.push(p);
    },
  });
const post = (op, payload) =>
  handle(
    new Request(origin + '/api/director/' + op, {
      method: 'POST',
      headers: user,
      body: JSON.stringify(payload),
    }),
  );
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
});
const p = await browser.newPage({ viewport: { width: 1360, height: 820 } });
p.setDefaultTimeout(15000);
const snap = async (tag) => {
  if (shots)
    await p.screenshot({ path: shots + '/swarm-' + tag + '.jpg', quality: 92 });
};
try {
  assert.equal((await post('home', {})).status, 200);
  assert.equal(
    (
      await post('settings', {
        openai: 'mock-openai-only',
        anthropic: 'mock-anthropic-only',
        repo: 'example/qa',
        github: 'mock-github-only',
      })
    ).status,
    200,
  );
  await p.route('**/*', async (r) => {
    const req = r.request();
    if (new URL(req.url()).origin !== origin) return r.abort();
    const response = await handle(
      new Request(req.url(), {
        headers: user,
        method: req.method(),
        body: req.postDataBuffer() || undefined,
      }),
    );
    if (!response.ok)
      issues.push(new URL(req.url()).pathname + ' ' + response.status);
    await r.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  p.on('pageerror', (e) => issues.push(e.message.slice(0, 90)));
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const message = async (text) => {
    await p.getByLabel('Message Donna', { exact: true }).fill(text);
    await btn('Send to Donna').click();
  };
  await p.goto(origin + '/');
  await p
    .getByRole('button', { name: 'Note', exact: true, disabled: false })
    .waitFor();
  await message('What should I check for this release?');
  await btn('Allow one call').waitFor();
  assert.equal(turns.length, 0);
  await btn('Allow one call').click();
  await p
    .locator('.dc-log')
    .getByText('Review the deployment checklist.')
    .waitFor();
  assert.equal(turns.length, 1);
  await message('Start a swarm to prepare a release checklist');
  await p.getByLabel('Task provider').selectOption('mixed');
  await btn('Review Git destination').click();
  await p.getByLabel(/Approve 3 paid calls/).check();
  assert.equal(await btn('Queue task').isDisabled(), true);
  await p.getByLabel(/Publish the final file/).check();
  assert.equal(turns.length, 1);
  await snap('approval');
  await btn('Queue task').click();
  const card = p.locator('.ac-task');
  await card
    .locator('.ac-steps')
    .getByText(/ready for QA/)
    .waitFor();
  await card.locator('[data-active=true]').getByText('Arthur').waitFor();
  await card.getByText('Planned').waitFor();
  assert.equal(branch, '');
  await card.getByRole('button', { name: 'Stop following' }).click();
  await card.getByRole('button', { name: 'Follow task 1' }).click();
  await card.getByRole('button', { name: 'Stop following' }).waitFor();
  await snap('active');
  release();
  const anchor = card.locator('a.ac-git');
  await anchor.waitFor();
  assert.equal(
    await anchor.getAttribute('href'),
    'https://github.com/example/qa/tree/' +
      branch +
      '/' +
      branch.replace('daftar/run-', 'daftar-'),
  );
  assert.deepEqual(turns, ['openai', 'claude', 'claude', 'openai']);
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await snap('delivered');
  await p.reload();
  await anchor.waitFor();
  await btn('Open result').click();
  await p.locator('.ac-result-text > pre').waitFor();
  assert.equal(await p.locator('.ac-result-text details').count(), 3);
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await snap('reopened');
  assert.deepEqual(issues, []);
  console.log(
    'PASS inline chat and three real queue turns with fixture providers, control gates, live handoffs and branch receipt, reload, no dialogs',
  );
} catch (e) {
  await snap('failed');
  console.error(
    issues,
    turns,
    await p.locator('.dc-notice,.ac-problem').allTextContents(),
  );
  throw e;
} finally {
  release();
  await Promise.allSettled(bg);
  await browser.close();
  db.close();
  globalThis.fetch = savedFetch;
}
