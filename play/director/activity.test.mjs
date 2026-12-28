import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './d1-testkit.mjs';
import { web } from './web.mjs';
import { enqueue } from './queue.mjs';

function setup(t) {
  const db = database();
  t.after(() => db.close());
  let calls = 0;
  t.after(() => assert.equal(calls, 0));
  async function home(user = 'a', data = {}) {
    const origin = 'https://office.test';
    const response = await web(
      new Request(origin + '/api/director/home', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'oai-authenticated-user-id': user,
        },
        body: JSON.stringify(data),
      }),
      { DB: db },
      {},
      null,
      async () => {
        calls++;
        throw Error();
      },
    );
    assert.equal(response.status, 200);
    return response.json();
  }
  async function create(
    project,
    changes = {},
    state = 'running',
    cursor = 4,
    receipt = null,
  ) {
    const id = crypto.randomUUID();
    await enqueue(db, project, id, {
      agents: ['daisy', 'arthur'],
      brief: 'Release',
      provider: 'mixed',
      phases: 2,
      rounds: 3,
      format: 'md',
      notes: true,
      goals: ['Hidden plan'],
      approval: 'hidden approval',
      ...changes,
    });
    db.sqlite
      .prepare(
        'UPDATE missions SET cursor=?,state=?,receipt=?,output=? WHERE id=?',
      )
      .run(
        cursor,
        state,
        receipt && JSON.stringify(receipt),
        'private artifact',
        id,
      );
    return id;
  }
  return { db, create, home };
}
test('canvas activity is opt-in, owner/project scoped and bounded to three newest completed steps', async (t) => {
  const { db, create, home } = setup(t);
  const first = (await home()).catalog[0];
  const second = crypto.randomUUID();
  db.sqlite
    .prepare('INSERT INTO projects VALUES(?,?,?,?)')
    .run(second, first.id, 'Second', Date.now() + 1);
  const foreign = (await home('b')).catalog[0].projectId;
  const id = await create(first.projectId);
  const adjacent = await create(second);
  const unrelated = await create(foreign);
  const put = db.sqlite.prepare(
    'INSERT INTO handoffs VALUES(?,?,?,?,?,?,?,?,?)',
  );
  for (const [i, text] of [
    'old',
    'Summary one. Hidden tail',
    'token=private',
    'X '.repeat(200),
    'Future cursor',
  ].entries())
    put.run(
      id,
      i,
      'daisy',
      1,
      1,
      text,
      'anthropic',
      75,
      '{"usage":"omit counters"}',
    );
  put.run(adjacent, 1, 'donna', 1, 1, 'Adjacent summary', 'openai', 70, 'null');
  put.run(unrelated, 1, 'donna', 1, 1, 'Other tenant', 'openai', 70, 'null');
  const classic = await home();
  assert.equal(classic.jobs.length, 2);
  assert.ok(classic.jobs.every((j) => !('activity' in j) && !('git' in j)));
  const result = await home('a', { canvas: true, projectId: first.projectId });
  assert.doesNotMatch(
    JSON.stringify(result),
    /Adjacent summary|Other tenant|Hidden tail|token=private|Future cursor|omit counters|private artifact|hidden approval|Hidden plan/,
  );
  const job = result.jobs.find((j) => j.id === id);
  assert.deepEqual(job.activity.current, {
    employee: 'arthur',
    step: 5,
    provider: 'anthropic',
    phase: 1,
    round: 2,
  });
  assert.deepEqual(
    job.activity.handoffs.map((h) => h.step),
    [4, 3, 2],
  );
  assert.ok(job.activity.handoffs[0].summary.length <= 104);
  assert.equal(job.activity.handoffs[1].summary, 'Content withheld');
  assert.equal(job.activity.handoffs[2].summary, 'Summary one.');
  assert.equal(job.git, null);
  assert.equal(result.jobs.find((j) => j.id === adjacent).activity, undefined);
  const switched = await home('a', { canvas: true, projectId: second });
  assert.equal(
    switched.jobs.find((j) => j.id === adjacent).activity.handoffs[0].summary,
    'Adjacent summary',
  );
  const stale = await home('b', { canvas: true, projectId: first.projectId });
  assert.equal(stale.jobs.length, 1);
  assert.equal(stale.jobs[0].id, unrelated);
  assert.doesNotMatch(JSON.stringify(stale), /Summary one|Adjacent summary/);
});
test('planned branches, saved commit context and both delivery receipt shapes are distinct', async (t) => {
  const { db, home, create } = setup(t);
  const project = (await home()).catalog[0].projectId;
  const repo = 'org/release',
    base = 'main',
    sha = 'a'.repeat(40);
  const target = { repo, base, sha };
  const job = await create(project, { target });
  const context = await create(project, {
    gitSnapshot: {
      repo,
      branch: 'fix/one',
      commits: [{ sha, message: 'do not relay', url: 'https://bad.test' }],
    },
  });
  const external = await create(project, {}, 'done', 18, {
    source: 'external',
    sha,
    url: 'https://github.com/' + repo + '/tree/donna/test',
  });
  const bad = await create(project, {}, 'done', 18, {
    source: 'external',
    sha,
    url: 'https://bad.test/' + repo + '/tree/donna/test',
  });
  const canvas = async () =>
    Object.fromEntries(
      (await home('a', { canvas: true })).jobs.map((j) => [j.id, j]),
    );
  const cards = await canvas();
  const branch = 'daftar/run-' + job;
  assert.deepEqual(cards[job].git, {
    repo,
    branch,
    commit: '',
    url: '',
    status: 'planned',
    base,
  });
  assert.deepEqual(cards[context].git, {
    repo,
    branch: 'fix/one',
    commit: sha,
    url: 'https://github.com/' + repo + '/commit/' + sha,
    status: 'context',
    base: '',
  });
  assert.equal(cards[external].git.branch, 'donna/test');
  assert.equal(cards[external].git.commit, sha);
  assert.equal(cards[external].activity.current, null);
  assert.equal(cards[bad].git, null);
  assert.equal(cards[bad].receipt, null);
  assert.doesNotMatch(JSON.stringify(cards), /https:\/\/bad.test|do not relay/);
  const delivery = {
    branch,
    commit: sha,
    url: 'https://github.com/' + repo + '/tree/' + branch + '/daftar-' + job,
  };
  db.sqlite
    .prepare(
      "UPDATE missions SET receipt=?,state='done',cursor=total WHERE id=?",
    )
    .run(JSON.stringify(delivery), job);
  const done = (await canvas())[job];
  assert.equal(done.activity.current, null);
  assert.deepEqual(done.git, { ...delivery, repo, base, status: 'delivered' });
});

test('hosted activity uses the connected owner’s actual providers without model or Git calls', async (t) => {
  const DB = database();
  t.after(() => DB.close());
  const env = {
    DB,
    DAFTAR_VAULT_KEY: 'ad'.repeat(32),
    OPENAI_API_KEY: 'mock-platform-only',
  };
  let network = 0;
  async function request(op, body, user = 'one') {
    const origin = 'https://office.test';
    const req = new Request(origin + '/api/director/' + op, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'oai-authenticated-user-id': user,
      },
      body: JSON.stringify(body),
    });
    const result = await web(req, env, {}, null, async () => {
      network++;
      throw Error();
    });
    assert.equal(result.status, 200);
    return result.json();
  }
  const key = 'mock-selected-credential';
  await request('settings', {
    openai: key,
    github: 'mock-repository-credential',
    repo: 'team/release',
  });
  const info = await request('home', { canvas: true });
  assert.deepEqual(info.config.providers, ['openai']);
  assert.equal(info.config.git, true);
  const id = crypto.randomUUID();
  await enqueue(DB, info.catalog[0].projectId, id, {
    provider: 'mixed',
    phases: 1,
    rounds: 1,
    agents: ['daisy', 'nora'],
    brief: 'Test',
  });
  DB.sqlite
    .prepare("UPDATE missions SET cursor=2,state='queued' WHERE id=?")
    .run(id);
  DB.sqlite
    .prepare(
      "INSERT INTO handoffs VALUES(?,1,'nora',1,1,?,'anthropic',50,null)",
    )
    .run(id, key);
  const result = await request('home', { canvas: true });
  const { current, handoffs } = result.jobs[0].activity;
  assert.equal(current.employee, 'donna');
  assert.equal(current.provider, 'openai');
  assert.equal(handoffs[0].provider, 'anthropic');
  assert.equal(handoffs[0].summary, 'Content withheld');
  assert.doesNotMatch(
    JSON.stringify(result),
    /mock-platform|mock-selected|mock-repository/,
  );
  const other = await request('home', { canvas: true }, 'other');
  assert.deepEqual(other.config.providers, []);
  assert.equal(other.config.git, false);
  assert.equal(network, 0);
});
