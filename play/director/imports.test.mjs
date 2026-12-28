import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, scrub, pinText } from './imports.mjs';
import { amend } from './notes.js';
import { customName } from './env-spec.mjs';
import { profiles, manifest, baseNames } from './profiles.mjs';
test('ChatGPT imports only current user-visible history, tolerates cycles and ignores alternate and tool branches', () => {
  const entry = (parent, role, text, hidden) => ({
    parent,
    message: {
      author: { role },
      content: { parts: [text] },
      metadata: { is_visually_hidden_from_conversation: hidden },
    },
  });
  const [r] = extract(
    JSON.stringify([
      {
        current_node: 'a',
        title: 'Game',
        mapping: {
          z: entry(null, 'assistant', 'EXCLUDED'),
          u: entry('a', 'user', 'Hi'),
          a: entry('b', 'assistant', 'こんにちは'),
          b: entry('c', 'tool', 'ignore me'),
          c: entry('u', 'assistant', 'hidden', true),
        },
      },
    ]),
  );
  assert.deepEqual(r, {
    title: 'Game',
    source: 'ChatGPT',
    text: 'You · Hi\nAssistant · こんにちは',
  });
});
test('Claude imported text is separate from non-text tool results', () => {
  const [r] = extract(
    JSON.stringify([
      {
        name: 'Project',
        chat_messages: [
          { sender: 'human', text: 'task' },
          {
            sender: 'assistant',
            content: [
              { type: 'tool_result', text: 'skip' },
              { type: 'text', text: 'answer' },
            ],
          },
        ],
      },
    ]),
  );
  assert.equal(
    pinText(r, r.text),
    '[Reference · Claude] Project\nYou · task\nAssistant · answer',
  );
  assert.throws(() => pinText(r, 'a'.repeat(4001)));
});
test('plain text masks common credentials and fails closed for unsupported JSON', () => {
  const key = 'sk-proj-' + 'FAKE'.repeat(12);
  for (const value of [
    key,
    'TOKEN=private-example',
    'Authorization: Bearer private-example',
    '-----BEGIN PRIVATE KEY-----\nprivate-example\n-----END PRIVATE KEY-----',
  ])
    assert.match(scrub(value), /^\[redacted(?: key)?\]$/);
  assert.equal(extract('hi ' + key, 'notes.md')[0].text, 'hi [redacted]');
  for (const data of ['', '[]', '{}', 'invalid', 'x'.repeat(17 * 1024 * 1024)])
    assert.throws(() => extract(data));
});
test('pin writes preserve drawings and concurrent edits, deduplicate exact notes, and use latest revision', async () => {
  const shape = {
    kind: 'pen',
    points: [
      [0, 0],
      [2, 2],
    ],
    color: 1,
  };
  const store = {
    version: 2,
    board: { version: 1, view: { x: 0, y: 0, k: 1 }, items: [shape] },
  };
  async function api(op, d) {
    assert.equal(d.employee, 'donna');
    assert.equal(d.projectId, 'p');
    if (op === 'board') return store;
    assert.equal(op, 'saveBoard');
    assert.equal(d.version, store.version);
    store.version++;
    store.board = d.board;
  }
  const item = { text: '[Atlas] Launch', x: 20, y: 20 };
  await amend(api, 'p', [item, item]);
  assert.equal(store.board.items.length, 2);
  await assert.rejects(amend(api, 'p', [item]), /Already/);
  await assert.rejects(
    amend(api, 'p', [], { ...item, text: 'stale' }),
    /changed/,
  );
  await amend(api, 'p', [], item);
  assert.equal(store.version, 4);
  assert.deepEqual(store.board.items, [shape]);
});
test('every profile offers supported custom names and a placeholder-only manifest', () => {
  for (const [profile, groups] of Object.entries(profiles)) {
    const vars = Object.values(groups).flat();
    assert.ok(vars.every(customName));
    const values = manifest(profile)
      .split('\n')
      .filter((s) => s && !s.startsWith('#'));
    assert.deepEqual(
      values,
      [...baseNames, ...vars].map((n) => n + '=REPLACE_ME'),
    );
  }
  assert.throws(() => manifest('constructor'));
});
