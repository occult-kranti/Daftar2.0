import { test } from 'node:test';
import assert from 'node:assert/strict';
import { review } from './quality.js';
import { runPanel } from './engine.mjs';
import { filesFor } from './records.js';
test('flag malformed artifacts and missed constraints', () => {
  assert.equal(review('- one', 'two short bullets', 'md').length, 1);
  assert.deepEqual(
    review('- One\n- Two', 'two short bullets under 3 words', 'md'),
    [],
  );
  assert.equal(review('a b c', 'under 3 words', 'md').length, 1);
  assert.equal(review('hello', 'at most 2 words', 'txt').length, 0);
  assert.equal(review('{', 'JSON only', 'json').length, 1);
});
test('phase goals follow the panel, handoffs stay out of the default file', async () => {
  const events = [];
  const r = await runPanel({
    brief: 'Book',
    agents: ['inez', 'henry'],
    phaseGoals: ['Plan chapter', 'Draft chapter'],
    phases: 2,
    onEvent: (e) => events.push(e),
    generate: ({ user }) => {
      assert.match(
        user,
        user.includes('Phase 1/') ? /Plan chapter/ : /Draft chapter/,
      );
      return 'work';
    },
  });
  assert.equal(filesFor(r).length, 1);
  assert.equal(filesFor({ ...r, events }, true).length, 4);
});

import { shape } from './quality.js';
test('distinct requested topics and repeat detection', () => {
  const shapeText = shape(
    'Give three bullets. Include design, QA and release.',
  );
  assert.match(shapeText, /Design:[\s\S]*QA:[\s\S]*Release:/);
  assert.equal(shape('Write a chapter.'), '');
  assert.match(
    review('- Copy\n- Copy', 'two short bullets', 'md').join(' '),
    /Repeated/,
  );
});
test('different labels do not conceal repeated content', () => {
  assert.match(
    review(
      '- One: This line repeats.\n- Two: This line repeats.',
      'two bullets',
      'md',
    ).join(' '),
    /Repeated/,
  );
});
