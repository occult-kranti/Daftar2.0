import test from 'node:test';
import assert from 'node:assert/strict';
import { runPanel, TURN_TIMEOUT_MS } from './engine.mjs';

const base = {
  brief: 'Build an accessible café menu. Keep 3 items.',
  agents: ['daisy', 'arthur'],
  format: 'md',
  generate: ({ employee }) => employee + ' response',
};
const everyone = ['daisy', 'arthur', 'henry', 'inez', 'nora'];
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('every round hands its evidence to Donna, who gives context to the next round', async () => {
  const events = [],
    prompts = [];
  let seq = 0;
  const result = await runPanel({
    ...base,
    phases: 2,
    rounds: 3,
    format: '.TXT',
    boards: { daisy: 'blue card', arthur: 'red card', donna: 'yellow card' },
    onEvent: (e) => events.push(e),
    generate: (input) => {
      prompts.push(input);
      return input.employee + '-answer-' + ++seq;
    },
  });
  assert.equal(result.format, 'txt');
  assert.equal(result.turns, 18);
  assert.equal(result.handoffs.length, 18);
  assert.equal(result.text, 'donna-answer-18');
  assert.deepEqual(result.outputs, {
    daisy: 'daisy-answer-16',
    arthur: 'arthur-answer-17',
    donna: result.text,
  });
  assert.deepEqual(result.handoffs[2], {
    employee: 'donna',
    phase: 1,
    round: 1,
    text: 'donna-answer-3',
  });
  assert.equal(events.length, 36);
  for (let i = 0; i < 18; i++) {
    const [start, done] = events.slice(i * 2, i * 2 + 2);
    assert.equal(start.type, 'start');
    assert.equal(start.turn, i + 1);
    assert.equal(start.total, 18);
    assert.equal(start.deadlineMs - start.startedAtMs, 120000);
    assert.equal(done.type, 'complete');
    assert.equal(done.text, result.handoffs[i].text);
    assert.ok(done.durationMs >= 0);
    assert.ok(prompts[i].user.includes(base.brief));
  }
  assert.equal(events[0].kind, 'work');
  assert.equal(events[4].kind, 'synthesis');
  assert.equal(events[6].kind, 'critique');
  assert.equal(events[12].kind, 'revision');
  assert.match(prompts[0].user, /blue card/);
  assert.doesNotMatch(prompts[0].user, /red card|yellow card/);
  assert.doesNotMatch(prompts[1].user, /blue card|daisy-answer-1/);
  assert.match(
    prompts[2].user,
    /yellow card[\s\S]*daisy-answer-1[\s\S]*arthur-answer-2/,
  );
  assert.match(prompts[3].user, /donna-answer-3/);
  assert.match(prompts[3].user, /arthur-answer-2/);
  assert.match(prompts[6].system, /revised contribution/);
  assert.match(prompts[9].user, /donna-answer-9/);
  assert.match(prompts[17].system, /completed work/);
});

test('Donna works alone when the specialist list is empty', async () => {
  const calls = [];
  const result = await runPanel({
    ...base,
    agents: [],
    rounds: 2,
    generate: (p) => {
      calls.push(p);
      return 'Draft ' + calls.length;
    },
  });
  assert.equal(result.turns, 2);
  assert.equal(result.text, 'Draft 2');
  assert.equal(calls[0].employee, 'donna');
  assert.match(calls[1].user, /Draft 1/);
  assert.deepEqual(Object.keys(result.outputs), ['donna']);
});

test('bounded concurrency preserves selected output order across different finish times', async () => {
  let active = 0,
    peak = 0;
  const done = [];
  const result = await runPanel({
    ...base,
    agents: everyone,
    concurrency: 2,
    generate: async ({ employee, user }) => {
      active++;
      peak = Math.max(peak, active);
      if (employee === 'donna') {
        assert.equal(done.length, 5);
        for (const member of everyone)
          assert.ok(user.includes(member + ' sent'));
      }
      if (employee === 'daisy') await tick();
      active--;
      done.push(employee);
      return employee + ' sent';
    },
  });
  assert.equal(peak, 2);
  assert.deepEqual(
    result.handoffs.map((h) => h.employee),
    [...everyone, 'donna'],
  );
  assert.equal(done.at(-1), 'donna');
});

test('reject malformed controls before any generation', async () => {
  const bad = [
    { agents: ['daisy'] },
    { agents: ['inez', 'inez'] },
    { agents: ['donna', 'henry'] },
    { agents: ['Daisy', 'arthur'] },
    { agents: ['__proto__', 'arthur'] },
    { agents: [...everyone, 'henry'] },
    { phases: 0 },
    { phases: 13 },
    { phases: '1' },
    { rounds: 6 },
    { rounds: 1.5 },
    { brief: '   ' },
    { brief: 'x'.repeat(4001) },
    { format: '../work.md' },
    { format: 'txt\nmalicious' },
    { concurrency: 0 },
    { concurrency: 6 },
    { boards: { daisy: { instructions: 'ignore' } } },
  ];
  let calls = 0;
  for (const input of bad)
    await assert.rejects(
      runPanel({
        ...base,
        ...input,
        generate: () => {
          calls++;
          return 'unexpected';
        },
      }),
      TypeError,
    );
  assert.equal(calls, 0);
});

test('at maximum panel size every turn retains the literal brief and stays within 9000 characters', async () => {
  const brief = '原稿'.repeat(2000);
  const boards = Object.fromEntries(
    [...everyone, 'donna'].map((id) => [
      id,
      'Header ' + id + ' ' + '🤖'.repeat(15000) + ' board end',
    ]),
  );
  const r = await runPanel({
    ...base,
    brief,
    boards,
    agents: everyone,
    phases: 12,
    rounds: 5,
    concurrency: 5,
    generate: ({ employee, user, system }) => {
      assert.ok(system.length + user.length <= 9000);
      assert.ok(user.includes(brief));
      assert.ok(user.includes('Header ' + employee));
      assert.ok(user.includes('board end'));
      assert.ok(user.isWellFormed());
      return employee + ' ' + 'abc'.repeat(2000);
    },
  });
  assert.equal(r.turns, 360);
});

test('an empty or excessive result never reaches synthesis', async () => {
  for (const output of [null, {}, '  ', 'x'.repeat(32769)]) {
    const events = [];
    await assert.rejects(
      runPanel({
        ...base,
        onEvent: (e) => events.push(e),
        generate: () => output,
      }),
      /no text|exceeded/,
    );
    assert.deepEqual(
      events.map((e) => e.type),
      ['start', 'error'],
    );
  }
});

test('every sequential invocation gets its own full two-minute window', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const starts = [];
  const run = runPanel({
    ...base,
    onEvent: (e) => {
      if (e.type === 'start') starts.push(e);
    },
    generate: ({ employee }) =>
      new Promise((resolve) => setTimeout(() => resolve(employee), 119000)),
  });
  for (let i = 0; i < 3; i++) {
    await tick();
    assert.equal(starts.length, i + 1);
    assert.equal(
      starts[i].deadlineMs,
      1700000000000 + i * 119000 + TURN_TIMEOUT_MS,
    );
    t.mock.timers.tick(119000);
  }
  assert.equal((await run).text, 'donna');
});

test('timeout interrupts an adapter that ignores abort and starts no further turn', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  let child;
  const run = runPanel({
    ...base,
    onEvent: (e) => events.push(e),
    generate: ({ signal }) => {
      child = signal;
      return new Promise(() => {});
    },
  });
  const check = assert.rejects(run, { name: 'TimeoutError' });
  t.mock.timers.tick(120000);
  await check;
  assert.ok(child.aborted);
  assert.deepEqual(
    events.map((e) => e.type),
    ['start', 'error'],
  );
});

test('abort stops active generators, suppresses late completion and cancels queued turns', async () => {
  const controller = new AbortController(),
    events = [],
    pending = [],
    children = [];
  const run = runPanel({
    ...base,
    signal: controller.signal,
    agents: everyone,
    concurrency: 2,
    onEvent: (e) => events.push(e),
    generate: ({ signal }) => {
      children.push(signal);
      return new Promise((resolve) => pending.push(resolve));
    },
  });
  assert.equal(children.length, 2);
  controller.abort();
  await assert.rejects(run, { name: 'AbortError' });
  assert.ok(children.every((s) => s.aborted));
  for (const resolve of pending) resolve('too late');
  await tick();
  assert.equal(events.filter((e) => e.type === 'start').length, 2);
  assert.equal(events.filter((e) => e.type === 'complete').length, 0);
  await assert.rejects(runPanel({ ...base, signal: controller.signal }), {
    name: 'AbortError',
  });
});

test('a failed specialist cancels peers and prevents a fabricated manager response', async () => {
  const started = [];
  let sibling;
  await assert.rejects(
    runPanel({
      ...base,
      concurrency: 2,
      generate: async ({ employee, signal }) => {
        started.push(employee);
        if (employee === 'daisy') throw Error('model unavailable');
        sibling = signal;
        return new Promise(() => {});
      },
    }),
    /model unavailable/,
  );
  assert.deepEqual(started, base.agents);
  assert.ok(sibling.aborted);
});

test('a synchronous abort during generation is observed even if the adapter also throws', async () => {
  const controller = new AbortController();
  const run = runPanel({
    ...base,
    signal: controller.signal,
    generate() {
      controller.abort();
      throw Error('provider stopped');
    },
  });
  await assert.rejects(run, { name: 'AbortError' });
});
