import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, place, route } from './layout.js';
test('wall detour', () =>
  assert.equal(route(place(seed(), 2, 1, 'wall'), [1, 1], [3, 1]).length, 5));
import { validate } from './layout.js';
test('all desks accessible', () => {
  for (const r of seed().rooms)
    assert.ok(route(seed(), [32, 20], [r.x + 6, r.y + 5]).length);
});
test('glass blocks, door opens', () => {
  assert.equal(route(place(seed(), 2, 1, 'glass'), [1, 1], [3, 1]).length, 5);
  assert.equal(route(place(seed(), 2, 1, 'door'), [1, 1], [3, 1]).length, 3);
});
test('no overwrites', () =>
  assert.throws(() => validate(place(seed(), 12, 9, 'wall'))));
import { inspect } from './layout.js';
test('sealed door rejected', () =>
  assert.throws(() =>
    inspect(place(place(seed(), 17, 18, 'wall'), 18, 18, 'glass')),
  ));
test('floor route bonus', () =>
  assert.equal(inspect(place(seed(), 17, 18, 'floor')).bonus, 0.02));
test('duplicate rejected', () => {
  let l = place(seed(), 0, 0, 'door');
  l.tiles.push(l.tiles[0]);
  assert.throws(() => inspect(l));
});
test('roundtrip mesh', () =>
  assert.ok(inspect(JSON.parse(JSON.stringify(seed()))).regions.length > 5));
