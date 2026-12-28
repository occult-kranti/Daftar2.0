import { test } from 'node:test';
import assert from 'node:assert/strict';
import { database } from './d1-testkit.mjs';
import { snapshotRoute } from './snapshots.mjs';
import { boardStatement, sql } from './queue.mjs';
import { blank, newCard } from '../studio/board.js';
const online = process.env.DAFTAR_TEST_SNAPSHOTS === '1';
test('independent snapshots preserve boards and deliveries with no credentials or active work', async (t) => {
  const db = database();
  t.after(() => db.close());
  const id = () => crypto.randomUUID(),
    alice = id(),
    bob = id(),
    projectId = id(),
    c = id(),
    actor = 'user:' + alice;
  const env = {
    DB: db,
    DAFTAR_SUPABASE: 'https://sample.supabase.co',
    DAFTAR_BACKUP_ACCESS: 'stub',
    DAFTAR_BACKUP_KEY: '01'.repeat(32),
  };
  if (online) Object.assign(env, JSON.parse(process.env.DAFTAR_TEST_CONFIG));
  const board = blank();
  board.items.push(newCard(board, 'A room overlooking a river'));
  await db.batch([
    sql(
      db,
      'INSERT INTO companies VALUES(?,?,?,?,?)',
      c,
      actor,
      'Sample',
      'Player',
      1,
    ),
    sql(
      db,
      'INSERT INTO projects VALUES(?,?,?,?)',
      projectId,
      c,
      'First build',
      2,
    ),
    boardStatement(db, projectId, 'donna', board, 0),
    sql(
      db,
      "INSERT INTO missions(id,project,spec,state,created,updated,total,output) VALUES(?,?,?,'done',1,2,1,?)",
      id(),
      projectId,
      JSON.stringify({
        brief: 'test task',
        format: 'md',
        target: { repo: 'private' },
      }),
      'Verified draft',
    ),
    sql(
      db,
      "INSERT INTO missions(id,project,spec,state,created,updated,total) VALUES(?,?,?,'queued',1,2,1)",
      id(),
      projectId,
      '{}',
    ),
  ]);
  const store = new Map();
  let tamper = false;
  const remote = async (url, opts) => {
    assert.doesNotMatch(opts.body, /river|Verified draft|private|First build/);
    const { owner, projectId, operation, savedAt, envelope, payload } =
      JSON.parse(opts.body);
    assert.ok(!opts.body.includes(alice));
    if (online) return await globalThis.backupTransport(url, opts);
    const slot = owner + projectId;
    if (operation === 'list')
      return Response.json(
        [...store].filter((a) => a[0].startsWith(owner)).map((a) => a[1]),
      );
    if (operation === 'load')
      return Response.json(
        store.has(slot)
          ? [{ ...store.get(slot), ...(tamper ? { saved_at: 11 } : {}) }]
          : [],
      );
    if (operation === 'delete') store.delete(slot);
    if (operation === 'save')
      store.set(slot, {
        project_id: projectId,
        saved_at: savedAt,
        payload,
        envelope,
      });
    return Response.json({ ok: true });
  };
  const origin = 'https://office.test';
  const call = async (op, user = alice) =>
    snapshotRoute(
      new Request(origin + '/api/director/' + op, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'oai-authenticated-user-id': user,
        },
        body: JSON.stringify({ projectId }),
      }),
      env,
      remote,
    );
  assert.equal((await call('backup', bob)).status, 404);
  assert.equal((await call('backup', '')).status, 403);
  try {
    const r = await call('backup');
    assert.equal(r.status, 200);
    assert.equal((await r.json()).jobs, 1);
    assert.equal(
      (await (await call('backups')).json()).items[0].title,
      'First build',
    );
    assert.equal((await (await call('backups', bob)).json()).items.length, 0);
    assert.equal((await call('restore', bob)).status, 404);
    if (!online) {
      tamper = true;
      assert.equal((await call('restore')).status, 502);
      tamper = false;
    }
    const result = await call('restore');
    assert.equal(result.status, 200);
    const copy = (await result.json()).projectId;
    assert.notEqual(copy, projectId);
    const job = await sql(
      db,
      'SELECT * FROM missions WHERE project=?',
      copy,
    ).first();
    assert.equal(job.output, 'Verified draft');
    assert.equal(job.state, 'done');
    assert.equal(JSON.parse(job.spec).target, undefined);
    assert.equal(
      JSON.parse(
        (await sql(db, 'SELECT body FROM boards WHERE project=?', copy).first())
          .body,
      ).items[0].text,
      board.items[0].text,
    );
  } finally {
    assert.equal((await call('dropBackup')).status, 200);
  }
  assert.equal((await (await call('backups')).json()).items.length, 0);
});
