import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewGitHub } from './git-github.mjs';
import { snapshot, destination } from './git-files.mjs';
import { writeBranch, handleGit } from './git-local.mjs';

const spec = () => [
  { path: 'notes/plan.md', content: 'A sample — café.' },
  { path: 'README.md', content: 'Hello' },
];
const pat = 'github_pat_' + 'X'.repeat(68);
const repo = 'demo/studio';
const id = 'a'.repeat(40);
function setup(t, mode) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const data = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, options, data });
    const route = new URL(url).pathname.slice(('/repos/' + repo).length);
    const reply = {
      '': {
        id: 1,
        full_name: repo,
        private: !(mode === 'visibility' && calls.length > 2),
        default_branch: 'main',
      },
      '/commits/main': { sha: id, commit: { tree: { sha: id } } },
      '/git/trees': { sha: id },
      '/git/commits': { sha: id },
      '/git/refs': { ref: data?.ref, object: { sha: id } },
    };
    if (mode === 'collision' && route === '/git/refs')
      return Response.json({ message: pat }, { status: 422 });
    if (!Object.hasOwn(reply, route)) throw Error('Unexpected request');
    return Response.json(reply[route]);
  });
  return calls;
}
test('strict relative names, conflict checks, size and secret screening', () => {
  for (const path of [
    '/abs',
    '../../file',
    'hidden/.git/config',
    '.github/workflows/build.yml',
    'CON.txt',
    'a//b',
    'a\\b',
    'run.',
    'id_rsa',
    'c.key',
    'a\nname',
    'C:/x',
  ]) {
    assert.throws(() => snapshot([{ path, content: 'x' }]), undefined, path);
  }
  for (const content of [pat, 'x'.repeat(262145), '\0', '\u202eabc'])
    assert.throws(() => snapshot([{ path: 'ok.txt', content }]));
  assert.throws(() => snapshot([...spec(), { path: 'NOTES', content: 'a' }]));
  assert.throws(() =>
    snapshot([...spec(), { path: 'Readme.md', content: 'a' }]),
  );
});
test('review snapshot is immutable and creates one new branch via GitHub only', async (t) => {
  const calls = setup(t);
  const files = spec();
  const review = await reviewGitHub(files, repo, pat);
  files[0].content = 'changed after review';
  assert.deepEqual(
    calls.map((c) => c.options.method),
    ['GET', 'GET'],
  );
  assert.ok(Object.isFrozen(review.files[0]));
  const result = await review.publish();
  assert.ok(
    result.url.startsWith('https://github.com/demo/studio/tree/daftar/export-'),
  );
  await assert.rejects(review.publish());
  assert.deepEqual(
    calls.map((c) => c.options.method),
    ['GET', 'GET', 'GET', 'POST', 'POST', 'POST'],
  );
  assert.equal(calls[3].data.tree[0].content, spec()[0].content);
  assert.equal(calls[3].data.tree[0].path, review.folder + '/' + files[0].path);
  assert.equal(calls[3].data.base_tree, id);
  assert.deepEqual(calls[4].data.parents, [id]);
  assert.equal(calls[5].data.ref, 'refs/heads/' + review.branch);
  for (const { url, options } of calls) {
    assert.equal(new URL(url).origin, 'https://api.github.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers.Authorization, 'Bearer ' + pat);
    assert.ok(!url.includes(pat) && !options.body?.includes(pat));
  }
  assert.ok(!JSON.stringify(review).includes(pat));
});
test('unsafe repositories and invalid tokens never reach transport', async (t) => {
  const calls = setup(t);
  for (const value of [
    'a/../x',
    'bad?url/x',
    'https://domain.test/foo',
    'bad#name/test',
    'a/' + pat,
  ])
    await assert.rejects(reviewGitHub(spec(), value, pat));
  await assert.rejects(reviewGitHub(spec(), repo, 'not a token'));
  assert.equal(calls.length, 0);
});
test('visibility changes block upload and cancel clears approval', async (t) => {
  const calls = setup(t, 'visibility');
  const review = await reviewGitHub(spec(), repo, pat);
  await assert.rejects(review.publish(), /unexpected/);
  assert.equal(calls.filter((c) => c.data).length, 0);
  const another = await reviewGitHub(spec(), repo, pat);
  another.forget();
  await assert.rejects(another.publish(), /expired/);
});
test('branch collision never retries or updates a ref', async (t) => {
  const calls = setup(t, 'collision');
  const review = await reviewGitHub(spec(), repo, pat);
  await assert.rejects(
    review.publish(),
    (err) => err.message.includes('422') && !err.message.includes(pat),
  );
  assert.equal(calls.filter((c) => c.url.endsWith('/git/refs')).length, 1);
  assert.equal(
    calls.some((c) => ['PATCH', 'PUT', 'DELETE'].includes(c.options.method)),
    false,
  );
});
test('bare export uses only plumbing and create-only ref with no checkout', async () => {
  const calls = [];
  const invoke = async (repo, args, input) => {
    calls.push({ args, input });
    return id;
  };
  const item = { ...destination(), files: spec() };
  await assert.rejects(
    writeBranch('dummy', { ...item, branch: 'main' }, invoke),
  );
  assert.equal(calls.length, 0);
  await writeBranch('dummy', item, invoke);
  assert.deepEqual(calls.at(-1).args, [
    'update-ref',
    '--no-deref',
    'refs/heads/' + item.branch,
    id,
    '0'.repeat(40),
  ]);
  assert.deepEqual(
    calls.filter((c) => c.args[0] === 'hash-object').map((c) => c.input),
    spec().map((f) => f.content),
  );
  assert.ok(
    calls.every((c) =>
      ['hash-object', 'mktree', 'commit-tree', 'update-ref'].includes(
        c.args[0],
      ),
    ),
  );
});
test('viewer denied before any Git operation', async () => {
  let code;
  await handleGit(
    { url: '/api/studio/git/create' },
    {
      writeHead(status) {
        code = status;
      },
      end() {},
    },
    { role: 'viewer' },
  );
  assert.equal(code, 403);
});

import { Readable } from 'node:stream';
test('local approval bound to manager, workspace, ticket, repo and branch, consumed once', async () => {
  let calls = 0,
    repo = 'demo';
  const actor = { id: 'owner', role: 'manager', workspace: 'sample' };
  const ports = {
    repository: async () => repo,
    writeBranch: async (_repo, item) => {
      calls++;
      assert.equal(item.files[0].content, spec()[0].content);
      return { branch: item.branch, commit: id };
    },
  };
  async function post(route, body, as = actor) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, {
      url: '/api/studio/git/' + route,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    });
    let status, result;
    const res = {
      writeHead(code) {
        status = code;
      },
      end(data) {
        result = JSON.parse(data);
      },
    };
    await handleGit(req, res, as, ports);
    return { status, result };
  }
  const { result } = await post('preview', { files: spec() });
  assert.equal(calls, 0);
  const grant = { ticket: result.ticket, branch: result.branch, confirm: true };
  for (const wrong of [{ id: 'another' }, { workspace: 'other' }])
    assert.equal(
      (await post('create', grant, { ...actor, ...wrong })).status,
      409,
    );
  assert.equal(
    (await post('create', { ...grant, branch: 'main' })).status,
    409,
  );
  assert.equal(
    (await post('create', { ...grant, confirm: false })).status,
    409,
  );
  repo = 'changed';
  assert.equal((await post('create', grant)).status, 409);
  repo = 'demo';
  assert.equal((await post('create', { ...grant, files: [] })).status, 201);
  assert.equal((await post('create', grant)).status, 409);
  assert.equal(calls, 1);
});
test('expired review refuses to upload', async (t) => {
  const calls = setup(t);
  const review = await reviewGitHub(spec(), repo, pat);
  t.mock.method(Date, 'now', () => review.expires);
  await assert.rejects(review.publish(), /expired/);
  assert.equal(calls.length, 2);
});
