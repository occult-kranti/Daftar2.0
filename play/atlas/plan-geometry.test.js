import test from 'node:test';
import assert from 'node:assert/strict';
import { clear, rooms, route } from './plan-geometry.js';

test('all six stations can be reached from each other and the main hall', () => {
  const stops = [[600, 390], ...rooms.map((room) => [room.x, room.y])];
  for (const a of stops)
    for (const b of stops) {
      if (a === b) continue;
      const path = route(a, b);
      assert.deepEqual(path.at(-1), b);
      let [x, y] = a;
      for (const [u, v] of path) {
        const n = Math.ceil(Math.hypot(u - x, v - y) * 3);
        for (let i = 1; i <= n; i++)
          assert.ok(
            clear(x + ((u - x) * i) / n, y + ((v - y) * i) / n),
            JSON.stringify([a, b, path]),
          );
        x = u;
        y = v;
      }
    }
});
test('walls and furniture block walks, while all doorways remain passable', () => {
  assert.equal(clear(-15, 390), false);
  for (const { door, wall, left, right, items } of rooms) {
    assert.ok(clear(door, wall));
    assert.ok(!clear(left, wall));
    assert.ok(!clear(right, wall));
    for (const { x, y } of items)
      assert.deepEqual(route([600, 390], [x, y]), []);
  }
});
