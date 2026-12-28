import { directory, examples, recommend } from './directory.js';
import test from 'node:test';
import assert from 'node:assert/strict';
test('office roles and suggested routing', () => {
  assert.equal(new Set(directory.map((x) => x[0])).size, 6);
  assert.deepEqual(
    ['', 'contest', 'test a layout', '予算', 'résumer', 'design', 'fix'].map(
      recommend,
    ),
    [null, 5, 1, 4, 3, 2, 0],
  );
  assert.equal(examples.length, 6);
});
