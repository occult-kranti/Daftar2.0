import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  blank,
  addBoardNote,
  boardText,
  writeBoard,
  fitBoard,
  parseBoard,
  readBoard,
  zoomView,
} from './board.js';
test('notes persist independently and drawings stay out of prompts', () => {
  const db = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => db.get(k) ?? null,
      setItem: (k, v) => db.set(k, v),
    },
  });
  try {
    addBoardNote('daisy', 'First');
    addBoardNote('Daisy', 'Second');
    addBoardNote('donna', 'Third');
    assert.equal(boardText('daisy'), 'First\n\nSecond');
    assert.equal(boardText('donna'), 'Third');
    const art = blank();
    art.items.push({
      kind: 'pen',
      points: [
        [1, 2],
        [3, 4],
      ],
      color: 1,
    });
    writeBoard('arthur', art);
    assert.equal(boardText('arthur'), '');
    assert.notEqual(
      readBoard('daisy').items[0].x,
      readBoard('daisy').items[1].x,
    );
    assert.throws(() => addBoardNote('daisy', ''));
  } finally {
    delete globalThis.localStorage;
  }
});
test('invalid imports cannot inject arbitrary attributes or malformed paths', () => {
  const board = blank();
  const parse = (item) =>
    parseBoard(JSON.stringify({ ...board, items: [item] }));
  assert.throws(() =>
    parse({
      kind: 'pen',
      color: 1,
      points: [
        [0, 2],
        ['x', 2],
      ],
    }),
  );
  assert.throws(() =>
    parse({ kind: 'note', x: 0, y: 0, text: 'ok', color: 7 }),
  );
  assert.throws(() => parse({ kind: 'unexpected' }));
  const note = { kind: 'note', x: 0, y: 0, text: 'ok', color: 1 };
  assert.deepEqual(parse({ ...note, html: 'extra' }).items[0], note);
});
test('pointer zoom anchors a fixed world coordinate and fits off-screen marks', () => {
  const v = { x: 100, y: -10, k: 2 };
  const next = zoomView(v, 3, 123, 456);
  assert.equal(next.x + 123 / next.k, v.x + 123 / v.k);
  assert.equal(next.y + 456 / next.k, v.y + 456 / v.k);
  const fit = fitBoard(
    [
      {
        kind: 'arrow',
        points: [
          [-100, 70],
          [600, 490],
        ],
      },
    ],
    400,
    500,
  );
  assert.equal(fit.x, 250);
  assert.equal(fit.y, 280);
  assert.ok(fit.k * 700 <= 352);
});
