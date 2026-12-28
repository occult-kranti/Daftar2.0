import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from './index.js';
const map = new Map();
globalThis.localStorage = {
  getItem: (k) => map.get(k),
  setItem: (k, v) => map.set(k, v),
};
const act = (cmd) =>
  request('command', { idempotencyKey: crypto.randomUUID(), ...cmd }).then(
    (r) => r.job,
  );
test('save and retrieve an actual offline document', async () => {
  const job = await act({
    action: 'draft',
    employee: 'daisy',
    family: 'writing',
    prompt: 'Launch notes for the Friday build',
  });
  await act({ action: 'approve', id: job.id, expectedRevision: job.revision });
  const artifact = await request('artifact/' + job.id);
  assert.match(artifact.text, /Friday build/);
});
const step = (j, action, extra) =>
  act({ action, id: j.id, expectedRevision: j.revision, ...extra });
const draft = (family, extra = {}) =>
  act({
    action: 'draft',
    family,
    prompt: 'Test ' + family,
    employee: 'daisy',
    ...extra,
  });
test('restart is blocked until fixture selection, verification unlocks acceptance', async () => {
  let j = await draft('restart');
  for (const a of [
    'approve',
    'meeting',
    'fixture',
    'approve',
    'review',
    'accept',
    'ship',
  ])
    j = await step(j, a);
  assert.equal(j.status, 'shipped');
  assert.equal(j.artifact.after.checkpoint, 7);
  assert.equal((await request('state')).budget.accepted, 1);
});
test('detect collisions and stale commands', async () => {
  const j = await draft('layout', {
    layout: {
      width: 6,
      height: 6,
      tiles: [
        { x: 2, y: 2 },
        { x: 2, y: 2 },
      ],
    },
  });
  assert.equal((await step(j, 'approve')).status, 'blocked');
  await assert.rejects(step(j, 'archive'), /Refresh/);
});
test('budget report contains actual counts and approved ceiling', async () => {
  await act({ action: 'cap', expectedLimit: 0, amount: 250000 });
  const j = await step(await draft('report'), 'approve');
  assert.equal(j.artifact.limitMicros, 250000);
  assert.equal(j.artifact.orders, (await request('state')).jobs.length);
});
test('handoff and revision preserve versions and create a new receipt', async () => {
  let j = await step(await draft('writing'), 'handoff', { to: 'henry' });
  j = await step(j, 'approve');
  assert.match(j.artifact.text, /Keyboard/);
  const original = j.artifact.digest;
  j = await step(j, 'handoff', { to: 'inez' });
  assert.equal(j.reviewer, 'inez');
  j = await step(j, 'revise', { note: 'Include focus order' });
  assert.equal(j.versions[0].artifact.digest, original);
  j = await step(j, 'approve');
  assert.match(j.artifact.text, /Include focus order/);
  assert.notEqual(j.artifact.digest, original);
});
test('concurrent idempotent repeats save once and reject changed inputs', async () => {
  const c = {
    action: 'draft',
    employee: 'henry',
    prompt: 'Design',
    idempotencyKey: crypto.randomUUID(),
  };
  const jobs = await Promise.all([act(c), act(c)]);
  assert.equal(jobs[0].id, jobs[1].id);
  await assert.rejects(act({ ...c, prompt: 'Changed' }), /reused/);
});
test('corruption and quota errors do not publish successful orders', async () => {
  const before = (await request('state')).jobs.length;
  const original = localStorage.setItem;
  try {
    localStorage.setItem = () => {
      throw Error();
    };
    await assert.rejects(draft('writing'), /Unable to save/);
  } finally {
    localStorage.setItem = original;
  }
  assert.equal((await request('state')).jobs.length, before);
  const [key, raw] = Array.from(map.entries())[0];
  try {
    map.set(key, '{');
    await assert.rejects(request('state'), /could not be read/);
  } finally {
    map.set(key, raw);
  }
});
test('portable plans are explicitly labeled, free and have no network route', async () => {
  const { plan } = await request('plan', {
    employee: 'nora',
    prompt: 'Budget report',
  });
  assert.equal(plan.model, 'Browser checklist');
  assert.equal(plan.family, 'report');
  await assert.rejects(
    draft('writing', { provider: 'openai' }),
    /browser-local/,
  );
});
test('summarize the supplied text after approval', async () => {
  const source =
    'Three invoices arrived. Two are pending. The office opens Monday.';
  const j = await step(await draft('summary', { source }), 'approve');
  assert.match(j.artifact.text, /pending/);
  assert.ok(j.artifact.text.length < source.length);
});
test('select key reservations in source order with exact spans', async () => {
  const source =
    'Office doors are grey. A form arrived. The amount was $32. Payment is pending.';
  const { artifact: a } = await step(
    await draft('summary', { source }),
    'approve',
  );
  assert.equal(a.text, 'The amount was $32.\nPayment is pending.');
  assert.equal(
    a.text,
    a.excerpts.map(({ start, end }) => source.slice(start, end)).join('\n'),
  );
});
test('hold browser inference behind explicit opt-in and execution approval', async (t) => {
  let creates = 0,
    closed = false;
  const source = 'First fact. Another fact.';
  globalThis.Summarizer = {
    availability: async () => 'available',
    create: async () => {
      creates++;
      return {
        summarize: async (text) => {
          assert.equal(source, text);
          return 'Two facts.';
        },
        destroy: () => {
          closed = true;
        },
      };
    },
  };
  t.after(() => {
    delete globalThis.Summarizer;
  });
  assert.equal((await request('capabilities')).native, 'available');
  await step(await draft('summary', { source }), 'approve');
  const j = await draft('summary', { source, native: true });
  assert.equal(creates, 0);
  assert.equal((await step(j, 'approve')).artifact.text, 'Two facts.');
  assert.equal(creates, 1);
  assert.ok(closed);
});
test('unsupported figures and omitted caveats revert to traceable excerpts', async (t) => {
  let answer = 'Payment was $400.';
  globalThis.Summarizer = {
    availability: async () => 'available',
    create: async () => ({
      summarize: async () => answer,
      destroy() {
        throw Error();
      },
    }),
  };
  t.after(() => {
    delete globalThis.Summarizer;
  });
  for (answer of ['Payment was $400.', 'Payment was $12.']) {
    const source = 'Payment of $12 is pending.';
    const j = await step(
      await draft('summary', { source, native: true }),
      'approve',
    );
    assert.match(j.artifact.fallback, /source excerpts/);
    assert.equal(j.artifact.text, source);
    assert.equal(j.artifact.sourceDigest.length, 64);
    assert.equal(j.artifact.method, 'All distinct source sentences');
  }
});
test('downloadable models require explicit opt-in and active user gesture', async (t) => {
  let called = false;
  globalThis.Summarizer = {
    availability: async () => 'downloadable',
    create() {
      called = true;
    },
  };
  t.after(() => {
    delete globalThis.Summarizer;
  });
  const source = '承認は未定です。進捗は保留です。';
  const j = await step(
    await draft('summary', { source, native: true }),
    'approve',
  );
  assert.equal(called, false);
  assert.match(j.artifact.text, /未定/);
  assert.equal((await request('state')).jobs[0].source, source);
  assert.equal(j.artifact.source, undefined);
});
test('prohibit unbounded inputs and false attribution', async () => {
  await assert.rejects(draft('summary', { source: 'x'.repeat(3001) }), /3000/);
  const original = globalThis.localStorage;
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw Error();
      },
    });
    const { request: temporary } = await import('./index.js?temporary');
    assert.equal((await temporary('state')).storage, 'memory');
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: original,
    });
  }
});
test('explicit counts keep a written number beside a numeric count and caveat', async () => {
  const source =
    'We completed 12 checks. Two defects remain. No date is confirmed.';
  const { job } = await request('command', {
    action: 'draft',
    family: 'summary',
    prompt: 'Keep the counts',
    employee: 'donna',
    source,
    idempotencyKey: crypto.randomUUID(),
  });
  const result = await step(job, 'approve');
  assert.match(result.artifact.text, /Two defects/);
});
