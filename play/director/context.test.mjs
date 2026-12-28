import assert from 'node:assert/strict';
import test from 'node:test';
import { promptFor } from '../studio/prompts.mjs';

const participants = ['daisy', 'arthur', 'henry', 'inez', 'nora'];
const brief =
  'Prepare an operational plan for the June launch of the ticketing application.';
const repeated =
  'Use the same staging account for the release rehearsal. Wait for the lead to approve before pushing.';
const findings = {
  daisy: 'API changes need a migration and a rollback plan.',
  arthur: 'Test checkout cancellation and delayed receipts.',
  henry: 'Keep the support action visible in the receipt view.',
  inez: 'No source currently confirms the launch date.',
  nora: 'The budget excludes tax and recurring support.',
  donna: 'Draft one. Resolve the date and assign the on-call team.',
};
const previous = Object.fromEntries(
  Object.entries(findings).map(([name, note]) => [
    name,
    [
      note,
      brief,
      repeated,
      repeated,
      ...Array.from(
        { length: 6 },
        (_, i) =>
          name +
          ' finding ' +
          i +
          '. ' +
          note +
          ' Account for the outstanding ticket.',
      ),
    ].join('\n'),
  ]),
);
const fixture = {
  brief,
  participants,
  previous,
  reports: previous,
  phase: 2,
  phases: 2,
  round: 3,
  rounds: 3,
  format: 'md',
  board: [brief, repeated, repeated, 'Ask Lee to check on Monday.'].join('\n'),
};
test('six-turn repeated-office fixture measures literal input characters', (t) => {
  const sizes = [...participants, 'donna'].map((employee) => {
    const { system, user } = promptFor({ ...fixture, employee });
    assert.ok(user.includes(brief));
    assert.ok(user.includes('Ask Lee'));
    assert.ok(user.includes(findings.donna));
    return system.length + user.length;
  });
  t.diagnostic(
    'sizes=' + sizes.join(',') + ' total=' + sizes.reduce((a, b) => a + b, 0),
  );
});
test('deduplication retains a conflicting decision, numeric changes, and the original reports', () => {
  const clone = structuredClone(previous);
  const { user } = promptFor({
    ...fixture,
    employee: 'donna',
    reports: { ...previous, nora: brief.replace('June', 'July') },
  });
  assert.equal(user.split(repeated).length, 2);
  assert.equal(user.split(brief).length, 2);
  assert.ok(user.includes('July launch'));
  assert.deepEqual(previous, clone);
});
test('specialists receive role-weighted evidence and Donna receives current reports', () => {
  const report = Object.fromEntries(
    participants.map((name) => [
      name,
      name + ' lead ' + '.'.repeat(1200) + ' ' + name + ' end',
    ]),
  );
  const render = (employee) =>
    promptFor({ ...fixture, employee, reports: report, previous: report }).user;
  const length = (s, id) =>
    s.split(id + ' lead ')[1].split(' ' + id + ' end')[0].length;
  assert.ok(
    length(render('daisy'), 'arthur') > length(render('nora'), 'arthur'),
  );
  assert.ok(
    length(render('donna'), 'arthur') > length(render('arthur'), 'arthur'),
  );
});

import { database } from './d1-testkit.mjs';
import { boardNotes, projectEvidence } from './context.mjs';
import { enqueue, tick } from './queue.mjs';
function office(t) {
  const db = database();
  t.after(() => db.close());
  db.sqlite.exec(
    "INSERT INTO companies VALUES('co','owner','Our office','Boss',1);INSERT INTO projects VALUES('p','co','First',1),('q','co','Second',1);",
  );
  return db;
}
test('notes require opt-in and only include employee and shared Donna note cards', async (t) => {
  const db = office(t);
  for (const name of ['daisy', 'arthur', 'donna']) {
    const board = {
      items: [
        { kind: 'note', text: name + ' release guidance' },
        { kind: 'image', text: 'omit this' },
      ],
    };
    db.sqlite
      .prepare('INSERT INTO boards VALUES(?,?,1,?)')
      .run('p', name, JSON.stringify(board));
    assert.equal(boardNotes(board), name + ' release guidance');
  }
  for (const notes of [false, true]) {
    const id = crypto.randomUUID();
    await enqueue(db, 'p', id, {
      ...fixture,
      agents: participants,
      provider: 'local',
      notes,
    });
    let prompt;
    await tick(
      { DB: db },
      async (p) => {
        prompt = p.user;
        return { text: 'Done' };
      },
      { id },
    );
    assert.equal(prompt.includes('donna release guidance'), notes);
    assert.equal(prompt.includes('daisy release guidance'), notes);
    assert.doesNotMatch(prompt, /arthur release|omit this/);
  }
});
test('evidence includes only completed current-project output and matching delivery receipts', async (t) => {
  const db = office(t);
  const id = crypto.randomUUID(),
    branch = 'daftar/run-' + id;
  const receipt = {
    branch,
    commit: 'a'.repeat(40),
    url: 'https://github.com/studio/notes/tree/' + branch + '/daftar-' + id,
  };
  for (const [project, state, output] of [
    ['p', 'done', 'Released on Monday.'],
    ['q', 'done', 'Hidden results'],
    ['p', 'blocked', 'Not delivered'],
  ]) {
    await enqueue(
      db,
      project,
      state === 'done' && project === 'p' ? id : crypto.randomUUID(),
      {
        provider: 'local',
        phases: 1,
        rounds: 1,
        agents: [],
        target: { repo: 'studio/notes' },
      },
    );
    db.sqlite
      .prepare(
        "UPDATE missions SET state=?,output=?,receipt=? WHERE state='queued'",
      )
      .run(state, output, JSON.stringify(receipt));
  }
  assert.equal(
    await projectEvidence(db, 'p'),
    'Delivered ' + branch + ' @ aaaaaaaaaaaa\nReleased on Monday.',
  );
  db.sqlite
    .prepare('UPDATE missions SET receipt=?')
    .run(JSON.stringify({ ...receipt, url: 'https://invalid.test' }));
  assert.equal(await projectEvidence(db, 'p'), 'Released on Monday.');
});
test('project context drops complete suspect outputs before truncation and never copies private spec fields', async (t) => {
  const db = office(t);
  await enqueue(db, 'p', crypto.randomUUID(), {
    provider: 'local',
    phases: 1,
    rounds: 1,
    agents: [],
    approval: 'private-stamp',
    brief: 'Private instructions.',
  });
  const set = db.sqlite.prepare("UPDATE missions SET state='done',output=?");
  for (const text of [
    'Historical key ' + 'sk-' + 'a'.repeat(34),
    '{"password":"demo"}',
    'Do not send ' + 'X '.repeat(300) + 'mock-personal-credential',
    'https://other.test/path?auth=foo',
  ]) {
    set.run(text);
    assert.equal(
      await projectEvidence(db, 'p', {
        OPENAI_API_KEY: 'mock-personal-credential',
      }),
      '',
    );
  }
  set.run('The schedule is ready.');
  assert.equal(await projectEvidence(db, 'p'), 'The schedule is ready.');
});
test('fully populated project context stays bounded with Git enabled', (t) => {
  const full = {
    ...fixture,
    sharedBoard: 'Check the calendar with Donna before scheduling.',
    evidence:
      'Delivered daftar/run-33333333-f4f4-4444-8888-abcabcabcabc @ aabbccddeeff\nThe prior review cleared the fallback.',
    gitSnapshot: {
      repo: 'org/tickets',
      branch: 'release',
      commits: Array.from({ length: 6 }, (_, i) => ({
        sha: String(i).repeat(40),
        message: 'Update checkout step ' + i,
      })),
    },
  };
  const sizes = [...participants, 'donna'].map((employee) => {
    const { system, user } = promptFor({ ...full, employee });
    assert.ok(user.includes('aabbccddeeff'));
    assert.ok(user.includes('org/tickets'));
    assert.ok(system.length + user.length <= 9000);
    return system.length + user.length;
  });
  t.diagnostic('extra context total=' + sizes.reduce((a, b) => a + b, 0));
});
