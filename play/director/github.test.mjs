import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectRepo, publishRun } from './github.mjs';

const id = '417bad70-ad62-4bfc-b8bb-1815be122e6c';
const env = {
  DAFTAR_GITHUB_TOKEN: 'fake-placeholder-key',
  DAFTAR_GITHUB_REPO: 'sample/repository',
  ANOTHER_SECRET: 'test-secret-value',
};
const folder = 'daftar-' + id,
  branch = 'daftar/run-' + id;
const files = [{ path: 'memo.txt', content: 'hello\n' }];
const target = {
  repo: env.DAFTAR_GITHUB_REPO,
  private: true,
  id: 123,
  base: 'main',
  sha: 'a'.repeat(40),
};
const task = { id, files, target };
const head = 'b'.repeat(40),
  baseTree = 'c'.repeat(40),
  newTree = 'd'.repeat(40),
  dir = 'e'.repeat(40);
function mock(overrides = {}) {
  const options = { ...overrides };
  const requests = [],
    writes = [];
  let exists = !!options.exists,
    metadataCalls = 0;
  async function fetcher(url, init) {
    const path = url.slice(
      ('https://api.github.com/repos/' + env.DAFTAR_GITHUB_REPO).length,
    );
    const data = init.body && JSON.parse(init.body);
    assert.ok(url.startsWith('https://api.github.com/repos/sample/repository'));
    assert.equal(init.redirect, 'error');
    assert.equal(
      init.headers.Authorization,
      'Bearer ' + env.DAFTAR_GITHUB_TOKEN,
    );
    assert.ok(init.headers['User-Agent']);
    assert.ok(
      !url.includes(env.DAFTAR_GITHUB_TOKEN) &&
        !init.body?.includes(env.DAFTAR_GITHUB_TOKEN),
    );
    requests.push([init.method, path]);
    if (init.method !== 'GET') {
      assert.equal(init.method, 'POST');
      writes.push([path, data]);
    }
    const json = Response.json.bind(Response);
    const ref = (name, sha) =>
      json({ ref: 'refs/heads/' + name, object: { type: 'commit', sha } });
    const root = {
      type: 'blob',
      mode: '100644',
      path: 'existing.txt',
      sha: '1'.repeat(40),
    };
    switch (path) {
      case '': {
        metadataCalls++;
        return json({
          full_name: target.repo,
          id: target.id,
          private: true,
          default_branch: target.base,
          ...options.meta,
          ...(metadataCalls === 2 ? options.newMeta : {}),
        });
      }
      case '/git/ref/heads/main':
        return ref('main', options.base || target.sha);
      case '/git/ref/heads/' + branch:
        return exists ? ref(branch, head) : json({}, { status: 404 });
      case '/git/commits/' + target.sha:
        return json({ sha: target.sha, tree: { sha: baseTree } });
      case '/git/trees/' + baseTree:
        return json({
          sha: baseTree,
          tree: [root, ...(options.collision ? [{ path: folder }] : [])],
        });
      case '/git/trees':
        return json({ sha: newTree });
      case '/git/commits':
        return json({
          sha: head,
          tree: { sha: newTree },
          parents: [{ sha: target.sha }],
        });
      case '/git/refs':
        exists = true;
        if (options.lost)
          throw Error('private error ' + env.DAFTAR_GITHUB_TOKEN);
        return ref(branch, head);
      case '/git/commits/' + head:
        return json({
          sha: head,
          tree: { sha: newTree },
          parents: [{ sha: options.parent || target.sha }],
          message: 'Add reviewed Daftar run ' + id,
        });
      case '/git/trees/' + newTree:
        return json({
          sha: newTree,
          tree: [
            { ...root, sha: options.edited ? '2'.repeat(40) : root.sha },
            { type: 'tree', path: folder, sha: dir },
          ],
        });
      case '/git/trees/' + dir + '?recursive=1':
        return json({
          sha: dir,
          tree: [
            {
              type: 'blob',
              mode: options.mode || '100644',
              path: 'memo.txt',
              sha: 'ce013625030ba8dba906f756967f9e9ca394464a',
            },
          ],
        });
      default:
        throw Error('Unhandled route ' + path);
    }
  }
  return { fetcher, writes, requests };
}

test('read-only approval snapshot and deterministic create-only publication', async () => {
  const { fetcher, writes } = mock();
  assert.deepEqual(await inspectRepo(env, fetcher), target);
  assert.equal(writes.length, 0);
  const receipt = await publishRun(env, task, fetcher);
  assert.deepEqual(receipt, {
    branch,
    commit: head,
    url: 'https://github.com/sample/repository/tree/' + branch + '/' + folder,
  });
  assert.deepEqual(
    writes.map(([path]) => path),
    ['/git/trees', '/git/commits', '/git/refs'],
  );
  assert.deepEqual(writes[0][1], {
    base_tree: baseTree,
    tree: [
      {
        path: folder + '/memo.txt',
        type: 'blob',
        mode: '100644',
        content: 'hello\n',
      },
    ],
  });
  assert.deepEqual(writes[1][1].parents, [target.sha]);
  assert.deepEqual(writes[2][1], { sha: head, ref: 'refs/heads/' + branch });
  assert.deepEqual(await publishRun(env, task, fetcher), receipt);
  assert.equal(writes.length, 3);
});
test('lost response is reconciled with the same reference', async () => {
  const { fetcher, writes } = mock({ lost: true });
  const receipt = await publishRun(env, task, fetcher);
  assert.equal(receipt.commit, head);
  assert.equal(writes.length, 3);
});
test('changed target, folder collision or moved default head blocks publication', async () => {
  for (const change of [
    { meta: { private: false } },
    { meta: { id: 87 } },
    { meta: { default_branch: 'release' } },
    { meta: { archived: true } },
    { meta: { permissions: { push: false } } },
    { base: head },
    { collision: true },
  ]) {
    const { fetcher, writes } = mock(change);
    await assert.rejects(publishRun(env, task, fetcher));
    assert.equal(writes.length, 0);
  }
});
test('rechecks repository before creating a reference', async () => {
  const { fetcher, writes } = mock({ newMeta: { private: false } });
  await assert.rejects(publishRun(env, task, fetcher), /visibility/);
  assert.equal(writes.length, 2);
});
test('an existing branch is never modified, including a different job payload', async () => {
  for (const change of [
    { parent: head },
    { edited: true },
    { mode: '100755' },
    {},
  ]) {
    const { fetcher, writes } = mock({ exists: true, ...change });
    const attempt = Object.keys(change).length
      ? task
      : { ...task, files: [{ ...files[0], content: 'modified' }] };
    await assert.rejects(
      publishRun(env, attempt, fetcher),
      /different content/,
    );
    assert.equal(writes.length, 0);
  }
});
test('reject invalid credentials, malformed approval and unsafe input before I/O', async () => {
  const { fetcher, requests } = mock();
  for (const config of [
    {},
    { ...env, DAFTAR_GITHUB_REPO: '../url' },
    { ...env, DAFTAR_GITHUB_TOKEN: 'bad\nvalue' },
  ])
    await assert.rejects(inspectRepo(config, fetcher));
  for (const patch of [
    { target: null },
    { target: { ...target, repo: 'elsewhere/repo' } },
    { id: 'main' },
    { files: [] },
    { files: [{ path: '../memo', content: 'secret' }] },
    { files: [{ path: '.github/workflows/start.yml', content: 'x' }] },
    { files: [{ path: 'file.txt', content: env.DAFTAR_GITHUB_TOKEN }] },
    { files: [{ path: 'file.txt', content: env.ANOTHER_SECRET }] },
  ])
    await assert.rejects(publishRun(env, { ...task, ...patch }, fetcher));
  assert.equal(requests.length, 0);
});
test('transport errors and provider payloads are redacted', async () => {
  const secret = env.DAFTAR_GITHUB_TOKEN;
  for (const bad of [
    async () => {
      throw Error(secret);
    },
    async () => new Response(secret, { status: 403 }),
    async () => new Response(secret),
  ]) {
    await assert.rejects(
      inspectRepo(env, bad),
      (e) => !e.message.includes(secret),
    );
  }
});
