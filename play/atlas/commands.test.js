import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCommand,
  resolveJob,
  resolveNote,
  resolveProject,
} from './commands.js';

function cases(rows) {
  for (const [line, want] of rows)
    assert.deepEqual(parseCommand(line), want, line);
}

test('camera movement uses bounded screen deltas and distinguishes zoom levels from changes', () =>
  cases([
    ['Hey Donna, please move left.', { type: 'pan', dx: -240, dy: 0 }],
    ['Pan down', { type: 'pan', dx: 0, dy: 240 }],
    [
      'Could you please move the camera to the right by 100 pixels',
      { type: 'pan', dx: 100, dy: 0 },
    ],
    ['scroll up 15px', { type: 'pan', dx: 0, dy: -15 }],
    ['pan down 0', null],
    ['pan down 9000', null],
    ['Zoom', { type: 'zoom', factor: 1.25 }],
    ['zoom out', { type: 'zoom', factor: 0.8 }],
    ['zoom in 50%', { type: 'zoom', factor: 1.5 }],
    ['zoom to 150%', { type: 'zoomTo', scale: 1.5 }],
    ['zoom to 0%', null],
    ['zoom out 101%', null],
    ['fit', { type: 'fit' }],
    ['zoom to fit', { type: 'fit' }],
    ['Center on “Release Notes”', { type: 'center', target: 'Release Notes' }],
    ['Follow current swarm', { type: 'follow', target: '' }],
    ['Follow swarm Alpha', { type: 'follow', target: 'Alpha' }],
    ['Stop following', { type: 'unfollow' }],
  ]));

test('move a single task or reference without panning the canvas', () =>
  cases([
    [
      'move task #2 right',
      { type: 'move', kind: 'task', target: '#2', dx: 240, dy: 0 },
    ],
    [
      'shift the note "Art Style" to the left by 160 px',
      { type: 'move', kind: 'note', target: 'Art Style', dx: -160, dy: 0 },
    ],
    ['arrange tasks', { type: 'arrange' }],
    ['tidy up', { type: 'arrange' }],
    ['Note: Plan A.\nPlan B!', { type: 'note', text: 'Plan A.\nPlan B!' }],
    [
      'Add a reference: https://example.org/aB',
      { type: 'note', text: 'https://example.org/aB' },
    ],
  ]));

test('assignment drafts preserve casing and punctuation', () =>
  cases([
    [
      'Assign Daisy to Audit JS.\nThen check CSS!',
      { type: 'assign', agent: 'daisy', prefill: 'Audit JS.\nThen check CSS!' },
    ],
    [
      'Donna, have Arthur review Version 3',
      { type: 'assign', agent: 'arthur', prefill: 'review Version 3' },
    ],
    [
      'start a swarm to Ship ROLY',
      { type: 'assign', agent: null, prefill: 'Ship ROLY' },
    ],
    ['send a task to Daisy', { type: 'assign', agent: 'daisy', prefill: '' }],
    [
      'send a task to Inez: Check citations.',
      { type: 'assign', agent: 'inez', prefill: 'Check citations.' },
    ],
    ['Assign Unknown to Ship', null],
    ['assign Daisy to', null],
  ]));

test('project and inspection commands', () =>
  cases([
    ['queue a project report', { type: 'report' }],
    ['create project Foo', { type: 'createProject', name: 'Foo' }],
    ['Switch to project New York', { type: 'project', target: 'New York' }],
    ['Switch project to Sky', { type: 'project', target: 'Sky' }],
    ['show me the status of task #3', { type: 'status', target: '#3' }],
    ['Status', { type: 'status', target: '' }],
    ['show Git branches', { type: 'show', view: 'branch', target: '' }],
    ['show swarm', { type: 'show', view: 'swarms', target: '' }],
    [
      'show handoffs for swarm Art',
      { type: 'show', view: 'handoffs', target: 'Art' },
    ],
    ['help', { type: 'help' }],
  ]));

test('mutating intents require a separate confirmation', () =>
  cases([
    ['stop task #1', { type: 'stop', target: '#1', confirm: true }],
    [
      'retry swarm Animations',
      { type: 'retry', target: 'Animations', confirm: true },
    ],
    [
      'remove note Metrics',
      { type: 'clear', target: 'Metrics', confirm: true },
    ],
    ['clear reference', { type: 'clear', target: '', confirm: true }],
  ]));

test('ordinary conversation, questions and bulk changes stay in chat', () => {
  for (const text of [
    undefined,
    {},
    '',
    'x'.repeat(10000),
    'note that this is different',
    'How do I move left?',
    'Can you stop task Alpha?',
    'Donna, please delete note A?',
    'Could you create project Launch?',
    'Is it safe to assign Daisy to help?',
    'What if we retry X',
    'do not follow',
    'Have you seen Henry?',
    'stop talking',
    'stop all tasks',
    'remove all notes',
    'retry everything',
    'Help me with a draft',
    'move left then stop task Alpha',
  ])
    assert.equal(parseCommand(text), null, String(text));
});

test('resolve only a unique row in the supplied project scope', () => {
  const a = { id: 'a1234', brief: 'Audit CSS', state: 'running' },
    b = { id: 'b5678', brief: 'Audit CSS styles', state: 'done' };
  const jobs = [a, b];
  assert.equal(resolveJob(jobs, '#2'), b);
  assert.equal(resolveJob(jobs, '#3'), null);
  assert.equal(resolveJob(jobs, 'current'), a);
  assert.equal(resolveJob([a, { ...b, state: 'queued' }], 'current'), null);
  assert.equal(resolveJob(jobs, 'audit'), null);
  assert.equal(resolveJob(jobs, 'AUDIT css'), a);
  assert.equal(resolveJob(jobs, 'b5678'), b);
  assert.equal(resolveJob(jobs, '567'), null);
  assert.equal(resolveJob(jobs, 'b567'), b);
  assert.equal(resolveJob(jobs, ''), null);
  const n = { text: '[Atlas] Grid rules' };
  assert.equal(resolveNote([n], 'grid rules'), n);
  assert.equal(resolveNote([n, { ...n }], 'grid rules'), null);
  const p = { projectId: '12', name: 'Acme', title: 'Rollout' };
  assert.equal(resolveProject([p], 'rollout'), p);
  assert.equal(resolveProject([p, { ...p, title: 'Beta' }], 'acme'), null);
});
