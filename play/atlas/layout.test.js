import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrange,
  jobKey,
  freeSlots,
  progress,
  topLeft,
  width,
  height,
} from './layout.js';
const origin = { x: 0, y: 0 };
test('no fixed canvas edge or collisions, even across negative coordinates', () => {
  const center = { x: -140000, y: 5000 };
  const slot = freeSlots([topLeft(center)], center);
  const found = new Set([JSON.stringify(topLeft(center))]);
  for (let i = 0; i < 500; i++) found.add(JSON.stringify(slot()));
  assert.equal(found.size, 501);
  assert.equal(
    found.has(
      JSON.stringify({
        x: center.x + width / 2 + 20,
        y: center.y - height / 2,
      }),
    ),
    true,
  );
});
test('new tasks respect moved cards, older notes and device namespaces', () => {
  const cloud = { id: 'one' },
    device = { ...cloud, device: true };
  const saved = { 'job:stale': origin, [jobKey(device)]: { x: 300, y: 60 } };
  const next = arrange([cloud, device], [topLeft(origin)], saved, origin);
  assert.deepEqual(Object.keys(next).sort(), ['device:one', 'job:one']);
  assert.deepEqual(next['device:one'], saved['device:one']);
  assert.notDeepEqual(next['job:one'], topLeft(origin));
  assert.deepEqual(
    arrange([device, cloud], [], next, { x: 800, y: -900 }),
    next,
  );
});
test('task status and progress come from the run and stay in range', () => {
  assert.equal(progress({ state: 'done' }).percent, 100);
  assert.equal(
    progress({ state: 'blocked', cursor: 3, total: 12 }).percent,
    25,
  );
  assert.equal(
    progress({ state: 'running', cursor: 17, total: 12 }).percent,
    100,
  );
  assert.equal(progress({ state: 'review' }).label, 'Review');
  assert.equal(progress({ state: 'queued' }).percent, 0);
});

test('portrait screens use the available height before adding another column', () => {
  const take = freeSlots([], origin, true);
  const rows = Array.from({ length: 8 }, () => take());
  assert.equal(new Set(rows.slice(0, 5).map((p) => p.x)).size, 1);
  assert.equal(new Set(rows.map((p) => JSON.stringify(p))).size, 8);
});
