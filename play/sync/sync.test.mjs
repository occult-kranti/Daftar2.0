import { createServer } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import * as Y from 'yjs';
import { attach, actor } from './server.mjs';
import { applyEdits, changes, seed, snapshot, entries } from './floor.js';

async function run(t, options = { path: ':memory:' }) {
  const server = createServer(),
    wss = attach(server, options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    for (const c of wss.clients) c.terminate();
    server.close();
  });
  const url = 'ws://127.0.0.1:' + server.address().port + '/sync';
  async function open(query = '', opts = {}) {
    const ws = new WebSocket(url + query, opts);
    let doc = new Y.Doc();
    const messages = [],
      waiting = [];
    ws.on('message', (raw, binary) => {
      const item = binary ? { update: true } : JSON.parse(raw);
      if (item.reset) {
        doc.destroy();
        doc = new Y.Doc();
      }
      if (binary) Y.applyUpdate(doc, raw);
      if (waiting.length) waiting.shift()(item);
      else messages.push(item);
    });
    const next = () =>
      messages.length
        ? Promise.resolve(messages.shift())
        : new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error('missing sync response')),
              1500,
            );
            waiting.push((x) => {
              clearTimeout(timer);
              resolve(x);
            });
          });
    assert((await next()).update);
    const welcome = await next();
    return {
      ws,
      next,
      welcome,
      get doc() {
        return doc;
      },
      send: (value) => ws.send(JSON.stringify(value)),
      floor: () => snapshot(doc.getMap('floor')),
    };
  }
  open.url = url;
  open.shutdown = async () => {
    const close = once(server, 'close');
    for (const c of wss.clients) c.terminate();
    server.close();
    await close;
  };
  return open;
}
const wall = { x: 2, y: 3, type: 'wall' },
  door = { x: 60, y: 10, type: 'door' },
  withTiles = (...tiles) => ({ ...seed(), tiles });
const layout = withTiles(wall);
const patch = (after = layout, before = seed()) => ({
  edits: changes(before, after),
  seq: 1,
});

test('a manager shares a draft and a viewer sees it but cannot mutate it', async (t) => {
  const open = await run(t),
    a = await open(),
    b = await open('?viewer=1');
  assert.equal(a.welcome.actor.role, 'manager');
  assert.equal(b.welcome.actor.role, 'viewer');
  a.send(patch());
  assert((await b.next()).update);
  assert.deepEqual(b.floor(), layout);
  assert((await a.next()).update);
  assert.equal((await a.next()).ack, 1);
  b.send({ comment: 'viewer note' });
  assert.equal((await b.next()).status, 'denied');
  b.send({ ...patch(), role: 'manager' });
  assert.equal((await b.next()).status, 'denied');
  a.send({ comment: 'first note', author: 'other' });
  assert((await b.next()).update);
  const [note] = b.doc.getArray('comments').toArray();
  assert.equal(note.text, 'first note');
  assert.equal(note.author, 'manager');
});

test('disjoint edits converge, stale overwrite is rejected and deletion syncs', async (t) => {
  const open = await run(t),
    a = await open(),
    b = await open();
  a.send(patch());
  b.send(patch(withTiles(door)));
  for (const c of [a, b]) {
    const all = await Promise.all([c.next(), c.next(), c.next()]);
    assert.equal(all.filter((m) => m.update).length, 2);
    assert.deepEqual(c.floor(), withTiles(wall, door));
  }
  b.send(patch(withTiles({ ...wall, type: 'glass' })));
  assert.equal((await b.next()).status, 'conflict');
  a.send(patch(layout, withTiles(wall, door)));
  assert((await b.next()).update);
  assert.deepEqual(b.floor(), layout);
});

test('multiple peers have individual cursors and disconnect removes only one', async (t) => {
  const open = await run(t),
    a = await open(),
    b = await open('?viewer=1'),
    c = await open();
  a.send({ cursor: { x: 100, y: 50 } });
  const first = (await c.next()).peer;
  assert.equal(first.role, 'manager');
  b.send({ cursor: { x: 14, y: 18 } });
  const other = (await c.next()).peer;
  assert.equal(other.role, 'viewer');
  assert.notEqual(first.id, other.id);
  a.ws.close();
  assert.equal((await c.next()).left, first.id);
});

test('reject invalid geometry, unknown keys and room overlaps atomically', () => {
  const doc = new Y.Doc();
  applyEdits(doc, patch().edits);
  assert.throws(() => entries(withTiles({ x: 12, y: 9, type: 'wall' })));
  assert.throws(() => entries(withTiles({ ...wall, x: -1 })));
  assert.throws(() => entries(withTiles({ ...wall, y: 40 })));
  assert.throws(() => entries(withTiles({ ...wall, type: 'job' })));
  assert.throws(() => entries(withTiles(wall, wall)));
  assert.throws(() =>
    applyEdits(doc, [
      {
        key: 'room:2',
        before: layout.rooms[2],
        after: { id: 2, x: 15, y: 12 },
      },
    ]),
  );
  assert.throws(() =>
    applyEdits(doc, [
      ...patch(withTiles(door)).edits,
      { key: 'arbitrary', before: null, after: door },
    ]),
  );
  assert.deepEqual(snapshot(doc.getMap('floor')), layout);
});

test('unauthorized origin and untrusted proxy rejected on the HTTP and upgrade paths', async (t) => {
  const open = await run(t);
  for (const headers of [
    { origin: 'http://foreign.example' },
    { 'x-forwarded-for': '127.0.0.1' },
  ]) {
    assert.equal(
      actor({
        url: '/',
        socket: { remoteAddress: '127.0.0.1' },
        headers: { host: 'localhost', ...headers },
      }),
      null,
    );
    const ws = new WebSocket(open.url, { headers });
    const [error] = await once(ws, 'error');
    assert.match(error.message, /403/);
  }
});

test('storage survives a restart with layout and comments', async (t) => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const dir = await mkdtemp('./.floor-test-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = dir + '/test.sqlite';
  const first = await run(t, { path });
  const a = await first();
  a.send(patch());
  await a.next();
  await a.next();
  a.send({ comment: 'Stored note' });
  await a.next();
  await a.next();
  await first.shutdown();
  const second = await run(t, { path });
  const viewer = await second('?viewer=1');
  assert.deepEqual(viewer.floor(), layout);
  assert.equal(viewer.doc.getArray('comments').get(0).text, 'Stored note');
  await second.shutdown();
});

test('malformed updates, forged author fields and binary writes never enter the document', async (t) => {
  const open = await run(t),
    a = await open();
  for (const bad of [
    { comment: 'x'.repeat(501) },
    { cursor: { x: -12, y: 10 } },
    { edits: [] },
    { comment: {} },
    { cursor: { x: '20', y: 10 } },
  ]) {
    a.send(bad);
    assert.equal((await a.next()).status, 'invalid');
  }
  a.ws.send(Y.encodeStateAsUpdate(new Y.Doc()));
  assert.equal((await a.next()).status, 'invalid');
  assert.equal(a.doc.getArray('comments').length, 0);
});

test('explicit tokens override demo privileges on HTTP and WebSocket', async (t) => {
  const manager = 'a'.repeat(32),
    viewer = 'b'.repeat(32);
  const names = ['DAFTAR_MANAGER_TOKEN', 'DAFTAR_VIEWER_TOKEN'];
  const saved = names.map((k) => process.env[k]);
  t.after(() =>
    names.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    }),
  );
  process.env.DAFTAR_MANAGER_TOKEN = manager;
  process.env.DAFTAR_VIEWER_TOKEN = viewer;
  const auth = (token) =>
    actor({
      url: '/',
      socket: { remoteAddress: '127.0.0.1' },
      headers: { host: 'localhost', authorization: 'Bearer ' + token },
    });
  assert.equal(auth('none'), null);
  assert.equal(auth(manager).role, 'manager');
  assert.equal(auth(viewer).role, 'viewer');
  const open = await run(t);
  const ws = new WebSocket(open.url, ['daftar.v1', 'ticket.' + viewer]);
  const [hello] = await once(ws, 'message');
  assert.ok(hello);
  assert.equal(ws.protocol, 'daftar.v1');
  ws.send(JSON.stringify(patch()));
  const [response] = await once(ws, 'message');
  assert.equal(JSON.parse(response).status, 'denied');
});

test('a server-side path constraint rejects an invalid layout without an update', async (t) => {
  const open = await run(t, {
    path: ':memory:',
    validate(l) {
      if (l.tiles.some((tile) => tile.x === 2)) throw Error('blocked');
    },
  });
  const a = await open();
  a.send(patch());
  assert.equal((await a.next()).status, 'invalid');
  const b = await open();
  assert.equal(b.doc.getMap('floor').size, 0);
});

test('100 most recent comments remain after a compaction and a fresh join', async (t) => {
  const open = await run(t);
  const viewer = await open('?viewer=1');
  const writers = [];
  for (let i = 0; i < 10; i++) writers.push(await open());
  let resetCount = 0;
  for (let i = 0; i < 260; i++) {
    writers[i % writers.length].send({ comment: 'note ' + i });
    let item = await viewer.next();
    if (item.reset) {
      resetCount++;
      item = await viewer.next();
    }
    assert.equal(item.update, true);
  }
  const retained = viewer.doc.getArray('comments').toArray();
  assert.equal(resetCount, 1);
  assert.equal(retained.length, 100);
  assert.equal(retained[0].text, 'note 160');
  assert.equal(retained[99].text, 'note 259');
  const late = await open('?viewer=1');
  assert.deepEqual(late.doc.getArray('comments').toArray(), retained);
});
