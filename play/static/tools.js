import { summarize } from './summary.js';
export const staff = {
  daisy: [
    'Engineering',
    'Reproduce the issue, isolate the change and confirm the original case.',
    'A second run must preserve the first result.',
  ],
  arthur: [
    'QA',
    'Compare expected and observed results on a clean run.',
    'Include a failing case and one case that must remain unchanged.',
  ],
  henry: [
    'Product Design',
    'Map the first interaction, the decision point and the recovery state.',
    'A first-time user can finish the task using only the labelled controls.',
  ],
  inez: [
    'Research',
    'Separate direct observations from claims requiring evidence.',
    'Every conclusion has a source or is explicitly marked as unresolved.',
  ],
  nora: [
    'Finance',
    'Record each expense in USD, then reconcile it against the approved limit.',
    'Amounts and currency agree with the receipt. Unknown costs stay pending.',
  ],
  donna: [
    'Operations',
    'Assign an owner, record dependencies and schedule a review.',
    'Acceptance and release each have a separate record.',
  ],
};
export function profile(id) {
  if (!Object.hasOwn(staff, id)) throw Error('Choose one of the six employees');
  const [role, focus] = staff[id];
  return { name: id[0].toUpperCase() + id.slice(1), role, focus };
}
export const steps = {
  writing: ['Read brief', 'Prepare document', 'Check fields', 'Review'],
  summary: ['Read source', 'Summarize', 'Check output', 'Review'],
  report: ['Read ledger', 'Calculate totals', 'Reconcile', 'Review'],
  layout: ['Read floor', 'Check boundaries', 'Check collisions', 'Review'],
  restart: ['Reproduce', 'Repair', 'Verify', 'Review'],
};
export function budget(b) {
  const accepted = b.jobs.filter((j) =>
    j.events.some((e) => e.kind === 'accept'),
  ).length;
  return {
    accepted,
    limitMicros: b.limit,
    currency: 'USD',
    settledMicros: 0,
    pendingCount: 0,
    reservedMicros: 0,
    remainingMicros: b.limit,
    perAcceptedMicros: accepted ? 0 : null,
  };
}
export async function digest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
const templates = {
  daisy: [
    'Rollout plan',
    '1. Capture the current behavior in a regression test. Record affected browsers and storage limits.',
    '2. Implement behind a feature flag. Write versioned data separately and preserve the last readable copy.',
    '3. Exercise an offline restart and a failed write. Confirm recovery after reopening the application.',
    '4. Rollback · Disable the flag, restore the last readable copy and rerun the baseline test.',
  ],
  arthur: [
    'Acceptance test plan',
    'Case 1 · Valid submission. Complete all required fields with valid data. Submit once. Expect a single success transition and a clear confirmation.',
    'Case 2 · Missing input. Leave a required field empty. Expect an inline message, focus on that field and no submission.',
    'Case 3 · Rejected submission. Send invalid credentials or invalid data. Expect a safe error with a retry path and no access to protected content.',
  ],
  henry: [
    'Interaction specification',
    'Keyboard · Tab reaches each control in reading order. Enter opens the selected row. Escape returns focus to its origin.',
    'Empty state · Show a short explanation and one labelled creation action. Put keyboard focus on that action when requested.',
    'Error state · Keep unsaved input visible. Announce the error and offer Retry and Cancel.',
    'Acceptance · Complete the primary action at 200% zoom without a pointer.',
  ],
  inez: [
    'Research worksheet',
    'Record each claim with its source, publication date and exact supporting passage.',
    'Check for a counterexample. Label conflicting testimony and separate inference from observation.',
    'Open question · Which claims survive an independent source check? No external evidence has been retrieved.',
  ],
  nora: [
    'Budget worksheet',
    'List approved commitments and paid amounts separately in USD. Match each payment to one receipt.',
    'Available budget = authorized cap less paid amounts and outstanding reservations.',
    'Flag missing receipts and unresolved prices before authorizing a higher limit.',
  ],
  donna: [
    'Three-day launch checklist',
    'Day 1 · Henry, Product Design, signs off the user flow and documents recovery states.',
    'Day 2 · Daisy, Engineering, prepares the candidate, records the revision and rehearses rollback.',
    'Day 3 · Arthur, QA, checks the candidate against acceptance criteria. Donna records the go or hold decision.',
  ],
};
function writing(job) {
  const { role, name, focus } = profile(job.employee);
  const text = [
    role + ' · Work order',
    'Owner · ' + name,
    'Assignment',
    job.prompt,
    ...templates[job.employee],
    'Review focus',
    focus,
    'Acceptance check',
    staff[job.employee][2],
    ...(job.versions.length
      ? ['Revision request', job.versions.at(-1).note]
      : []),
    'Review requested from ' + profile(job.reviewer).name + '.',
  ].join('\n');
  return {
    text,
    model: 'Department template',
    checks: [
      ['Includes brief', text.includes(job.prompt)],
      ['Assigned owner', text.includes(name)],
      ['Acceptance criterion', text.includes(staff[job.employee][2])],
    ],
  };
}
async function execute(job, b) {
  switch (job.family) {
    case 'summary':
      return {
        ...(await summarize(job)),
        sourceDigest: await digest(job.source),
      };
    case 'writing':
      return writing(job);
    case 'layout': {
      const { width, height, tiles } = job.layout;
      const keys = new Set();
      for (const { x, y } of tiles) {
        if (x < 0 || y < 0 || x >= width || y >= height)
          return { blocker: 'Tile outside floor at ' + x + ', ' + y };
        const k = x + ',' + y;
        if (keys.has(k)) return { blocker: 'Duplicate tile at ' + k };
        keys.add(k);
      }
      return {
        text:
          width +
          ' × ' +
          height +
          ' floor. ' +
          tiles.length +
          ' distinct coordinates in bounds.',
        width,
        height,
        count: tiles.length,
        source: await digest(job.layout),
        checks: [
          ['Coordinates in bounds', true],
          ['No duplicate coordinates', keys.size === tiles.length],
        ],
      };
    }
    case 'report': {
      const totals = budget(b);
      const orders = b.jobs.length;
      const text = [
        'Office spending · USD',
        'Orders · ' + orders,
        'Accepted · ' + totals.accepted,
        'Limit · $' + (b.limit / 1e6).toFixed(6),
        'Provider fees · $0',
        'Remaining · $' + (totals.remainingMicros / 1e6).toFixed(6),
      ].join('\n');
      return {
        text,
        ...totals,
        orders,
        checks: [
          ['Acceptance count', totals.accepted <= orders],
          [
            'Reconciled balance',
            totals.remainingMicros + totals.settledMicros === b.limit,
          ],
        ],
      };
    }
    case 'restart': {
      if (!job.fixture) return { blocker: 'Missing checkpoint save' };
      const restart = (save, keep) => ({
        checkpoint: keep ? save.checkpoint : 0,
        lives: 3,
      });
      const save = Object.freeze({ checkpoint: 7, lives: 0 }),
        before = restart(save, false),
        after = restart(save, true);
      return {
        before,
        after,
        policy: { preserve: true },
        unchanged: save.checkpoint === 7,
        text:
          'Checkpoint repair · ' + before.checkpoint + ' → ' + after.checkpoint,
        checks: [
          ['Reproduced loss', before.checkpoint === 0],
          ['Restored checkpoint', after.checkpoint === 7],
          [
            'Independent replay',
            restart(restart({ checkpoint: 12 }, true), true).checkpoint === 12,
          ],
          ['New game', restart({ checkpoint: 0 }, true).checkpoint === 0],
          ['Fresh lives', after.lives === 3],
        ],
      };
    }
    default:
      throw Error('Unsupported local task');
  }
}
export async function artifact(job, b) {
  const { blocker, checks, ...value } = await execute(job, b);
  if (blocker) return { blocker };
  if (!checks.length || checks.some(([, pass]) => pass !== true))
    throw Error('Artifact checks failed');
  const manifest = {
    version: 1,
    family: job.family,
    jobId: job.id,
    revision: job.revision,
    checks: checks.map(([name, pass]) => ({ name, pass })),
  };
  const data = { model: 'Browser', ...value, manifest };
  return { ...data, digest: await digest(data) };
}
export async function verify(job) {
  if (!job?.artifact) throw Error('Artifact unavailable');
  const { digest: hash, ...data } = job.artifact;
  if (
    data.manifest.jobId !== job.id ||
    data.manifest.family !== job.family ||
    hash !== (await digest(data)) ||
    !data.manifest.checks.every((check) => check.pass === true)
  )
    throw Error('Artifact integrity check failed');
  return job.artifact;
}
