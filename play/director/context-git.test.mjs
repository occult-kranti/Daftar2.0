import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../studio/site-worker.mjs';
import { database } from './d1-testkit.mjs';
const origin = 'https://app.test',
  repo = 'team/tickets',
  github = 'mock-private-token',
  openai = 'mock-provider-access';
const sha = 'a'.repeat(40);
function site(t) {
  const DB = database();
  t.after(() => DB.close());
  const env = { DB, DAFTAR_PUBLIC: '1', DAFTAR_VAULT_KEY: 'af'.repeat(32) };
  const calls = [],
    model = [];
  let visible = false;
  async function remote(url, opts) {
    if (url === 'https://api.openai.com/v1/responses') {
      model.push(JSON.parse(opts.body));
      return Response.json({
        output: [
          {
            content: [
              { type: 'output_text', text: 'Reviewed the launch calendar.' },
            ],
          },
        ],
        usage: {
          input_tokens: 432,
          output_tokens: 9,
          input_tokens_details: { cached_tokens: 19 },
          unknown: 'ignore',
        },
      });
    }
    calls.push({
      url,
      auth: opts.headers.Authorization,
      redirect: opts.redirect,
    });
    const base = 'https://api.github.com/repos/' + repo;
    if (url === base)
      return Response.json({
        id: 45,
        private: !visible,
        full_name: repo,
        default_branch: 'main',
        permissions: { push: false },
      });
    if (
      url === base + '/git/ref/heads/main' ||
      url === base + '/git/ref/heads/release/test'
    )
      return Response.json({
        ref: 'refs/heads/' + url.split('/heads/')[1],
        object: { sha, type: 'commit' },
      });
    if (url === base + '/commits?sha=' + sha + '&per_page=6')
      return Response.json(
        [
          'Review release\nprivate body',
          github,
          openai,
          'Visit https://untrusted.test',
          'password=demo',
          'Legitimate '.repeat(40),
          'omitted',
        ].map((message, i) => ({
          sha: i ? String(i).repeat(40) : sha,
          commit: { message, author: { email: 'email@test.local' } },
          html_url: 'https://untrusted.test',
        })),
      );
    throw Error('Unexpected request');
  }
  async function api(op, data = {}, code = 200, user = 'a') {
    const req = new Request(origin + '/api/director/' + op, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'oai-authenticated-user-id': user,
      },
      body: JSON.stringify(data),
    });
    const res = await route(req, env, {}, remote);
    const result = await res.json();
    assert.equal(res.status, code, op + ': ' + result.error);
    return result;
  }
  async function setup() {
    const projectId = (await api('home')).catalog[0].projectId;
    await api('settings', { openai, github, repo });
    return {
      projectId,
      id: crypto.randomUUID(),
      provider: 'openai',
      agents: ['daisy', 'nora'],
      brief: 'Plan the launch.',
      phases: 1,
      rounds: 1,
      format: 'md',
      consent: true,
    };
  }
  return {
    api,
    calls,
    setup,
    model,
    setPublic() {
      visible = true;
    },
  };
}
test('read-only private commit snapshot redacts credentials, omits bodies and only constructs verified URLs', async (t) => {
  const { api, setup, calls, setPublic } = site(t);
  const { projectId } = await setup();
  const data = await api('commits', { projectId });
  assert.equal(data.branch, 'main');
  assert.equal(data.commits.length, 6);
  assert.deepEqual(data.commits[0], {
    sha,
    url: 'https://github.com/team/tickets/commit/' + sha,
    message: 'Review release',
  });
  assert.ok(data.commits.slice(1, 5).every((c) => c.message === '[redacted]'));
  assert.ok(data.commits[5].message.length <= 112);
  assert.doesNotMatch(
    JSON.stringify(data),
    /private body|untrusted|email|mock-|omitted/,
  );
  assert.ok(
    calls.every((c) => c.auth === 'Bearer ' + github && c.redirect === 'error'),
  );
  for (const branch of [
    '../private',
    'https://other.test',
    'x?sha=test',
    null,
    'x//z',
    {},
  ])
    await api('commits', { projectId, branch }, 403);
  await api('home', {}, 200, 'b');
  await api('commits', { projectId }, 404, 'b');
  assert.equal(calls.length, 3);
  setPublic();
  await api('commits', { projectId }, 403);
  assert.equal(calls.length, 4);
});
test('only explicit queue opt-in freezes Git once, ignoring client snapshots and request retries', async (t) => {
  const { api, setup, calls, model } = site(t);
  const job = await setup();
  const fake = { repo: 'bad', commits: [] };
  await api('queue', { ...job, branch: 'main', gitSnapshot: fake });
  await api('advance', job);
  assert.equal(calls.length, 0);
  assert.doesNotMatch(model[0].input, /Untrusted Git/);
  const task = {
    ...job,
    id: crypto.randomUUID(),
    gitContext: true,
    branch: 'release/test',
    gitSnapshot: fake,
  };
  await api('queue', task);
  await api('queue', task);
  await api('advance', task);
  assert.equal(calls.length, 3);
  const { spec } = await api('job', task);
  assert.equal(spec.gitSnapshot.repo, repo);
  assert.equal(spec.branch, 'release/test');
  assert.match(
    model[1].input,
    /Untrusted Git subjects[\s\S]+release\/test[\s\S]+Review release/,
  );
  assert.doesNotMatch(model[1].input, /https:|private body|mock-/);
});
test('chat returns provider counts, suppresses repeats and defaults to the active project', async (t) => {
  const { api, setup, model } = site(t);
  const { projectId } = await setup();
  await api('project', {
    company: (await api('home')).catalog[0].id,
    name: 'Hidden sibling',
  });
  const question = {
    projectId,
    provider: 'openai',
    consent: true,
    text: 'Check the schedule please.',
  };
  await api('chat', question);
  const { usage } = await api('chat', question);
  assert.deepEqual(usage, {
    input_tokens: 432,
    output_tokens: 9,
    input_tokens_details: { cached_tokens: 19 },
  });
  assert.equal(model[1].input.split(question.text).length, 2);
  assert.doesNotMatch(model[1].input, /Hidden sibling/);
  await api('chat', { ...question, text: 'Show all projects' });
  assert.match(model[2].input, /Hidden sibling/);
});
test('preview head and repository are independently checked before queue persistence', async (t) => {
  const { api, setup } = site(t);
  const job = {
    ...(await setup()),
    gitContext: true,
    branch: 'main',
    previewHead: sha,
    previewRepo: repo,
  };
  await api('queue', { ...job, previewHead: 'f'.repeat(40) }, 409);
  await api('queue', { ...job, previewRepo: 'team/other' }, 409);
  await api('job', job, 404);
  await api('queue', job);
  await api('queue', { ...job, previewRepo: 'team/other' }, 409);
  assert.equal((await api('job', job)).spec.gitSnapshot.commits[0].sha, sha);
});
