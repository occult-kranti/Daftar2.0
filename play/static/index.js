import { capabilities } from './summary.js';
import { profile, steps, budget, digest, artifact, verify } from './tools.js';
import { board, transaction, storage } from './storage.js';
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
let active = null;
function text(input, max = 1200) {
  check(
    typeof input === 'string' && input.trim() && input.length <= max,
    'Enter 1–' + max + ' characters',
  );
  return input.trim();
}
function familyOf({ family, prompt }) {
  const value =
    family ||
    (/layout|floor/i.test(prompt)
      ? 'layout'
      : /budget|report/i.test(prompt)
        ? 'report'
        : /restart|checkpoint/i.test(prompt)
          ? 'restart'
          : 'writing');
  check(Object.hasOwn(steps, value), 'Unknown task');
  return value;
}
function draft(b, c) {
  const prompt = text(c.prompt),
    family = familyOf(c),
    employee = c.employee;
  check(
    !c.provider || c.provider === 'local',
    'Only browser-local tasks are available',
  );
  const owner = profile(employee);
  const reviewer = employee === 'arthur' ? 'nora' : 'arthur';
  const j = {
    id: uid(),
    employee,
    reviewer,
    family,
    prompt,
    provider: ['writing', 'summary'].includes(family) ? 'local' : undefined,
    model:
      family === 'writing'
        ? 'a department template'
        : family === 'summary'
          ? c.native === true
            ? 'the browser Summarizer or local excerpts'
            : 'local source excerpts'
          : 'Browser',
    status: 'draft',
    revision: 0,
    focus: owner.focus,
    usage: {
      estimatedMicros: 0,
      currency: 'USD',
      reservedMicros: 0,
      settledMicros: null,
      reconciliation: 'quoted',
    },
    difficulty: family === 'restart' ? 'moderate' : 'small',
    steps: steps[family].map((name) => ({ name, done: false })),
    events: [],
    versions: [],
    artifact: null,
    blocker: null,
    quality: null,
  };
  if (family === 'layout') {
    const { width, height, tiles } = c.layout || {};
    check(
      [width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 512) &&
        Array.isArray(tiles) &&
        tiles.length > 0 &&
        tiles.length <= 2560,
      'Provide a bounded floor with 1–2560 tiles',
    );
    j.layout = {
      width,
      height,
      tiles: tiles.map((t) => {
        check(
          Number.isInteger(t?.x) && Number.isInteger(t?.y),
          'Use integer coordinates',
        );
        return { x: t.x, y: t.y };
      }),
    };
  }
  check(
    b.jobs.length < 250,
    'This local board holds up to 250 orders. Save a copy before starting a new board.',
  );
  if (family === 'summary') {
    j.source = text(c.source, 3000);
    j.native = c.native === true;
  }
  b.jobs.unshift(j);
  return j;
}

const actions = {
  draft: ['approve', 'archive', 'handoff'],
  blocked: ['fixture', 'meeting', 'archive'],
  review: ['review', 'revise', 'handoff', 'archive'],
  verified: ['accept', 'archive'],
  accepted: ['ship', 'archive'],
};
async function command(b, c) {
  const { action, id } = c;
  if (action === 'cap') {
    check(
      c.expectedLimit === b.limit &&
        Number.isSafeInteger(c.amount) &&
        c.amount >= 0 &&
        c.amount <= 1e12,
      'Invalid or stale budget',
    );
    b.limit = c.amount;
    return null;
  }
  if (action === 'retire') {
    const i = b.skills.findIndex(
      (s) => s.employee === c.employee && s.id === id,
    );
    check(i >= 0, 'Unknown skill');
    b.skills.splice(i, 1);
    return null;
  }
  const j =
    action === 'draft' ? draft(b, c) : b.jobs.find((job) => job.id === id);
  check(j, 'Order unavailable');
  if (action !== 'draft') {
    check(j.revision === c.expectedRevision, 'Refresh the order');
    check(actions[j.status]?.includes(action), 'Action unavailable');
  }
  let detail = j.focus;
  switch (action) {
    case 'approve': {
      const started = performance.now();
      let result;
      if (j.native)
        active = {
          employee: j.employee,
          id: j.id,
          leaseUntil: Date.now() + 33000,
        };
      try {
        result = await artifact(j, b);
      } finally {
        active = null;
      }
      Object.assign(j.usage, {
        settledMicros: 0,
        reconciliation: 'settled',
        durationMs: Math.round(performance.now() - started),
      });
      if (result.blocker) {
        j.status = 'blocked';
        detail = j.blocker = result.blocker;
      } else {
        j.status = 'review';
        j.artifact = result;
        j.model = result.model;
        j.steps.slice(0, 3).forEach((s) => (s.done = true));
        detail =
          result.manifest.checks.length + ' checks passed. Ready for review.';
      }
      break;
    }
    case 'fixture':
      check(j.family === 'restart', 'No save needed');
      j.fixture = 'checkpoint-v1';
      j.blocker = null;
      j.status = 'draft';
      detail = 'Checkpoint selected. Approve to rerun.';
      break;
    case 'meeting':
      check(!j.meeting, 'Already recorded');
      detail =
        j.family === 'restart'
          ? 'Select the bundled save.'
          : 'Archive and correct the floor.';
      j.meeting = [
        j.employee + ': ' + j.blocker,
        j.reviewer + ': ' + j.steps[2].name,
        'Donna: ' + detail,
      ];
      break;
    case 'handoff': {
      const target = profile(c.to);
      if (j.status === 'draft') {
        j.employee = c.to;
        j.focus = target.focus;
        if (j.reviewer === c.to)
          j.reviewer = c.to === 'arthur' ? 'nora' : 'arthur';
      } else {
        check(c.to !== j.employee, 'Choose an independent reviewer');
        j.reviewer = c.to;
      }
      detail =
        'Assigned to ' + target.name + (c.note ? ' · ' + text(c.note) : '');
      break;
    }
    case 'revise':
      check(
        j.versions.length < 12,
        'Revision limit reached. Start a new order.',
      );
      detail = text(c.note);
      j.versions.push({ artifact: await verify(j), note: detail, at: now() });
      j.artifact = null;
      j.status = 'draft';
      j.steps.forEach((s) => (s.done = false));
      break;
    case 'review':
      await verify(j);
      j.steps[3].done = true;
      j.status = 'verified';
      j.quality = 100;
      detail =
        profile(j.reviewer).name +
        ' · Verified' +
        (c.note ? ' · ' + text(c.note) : '');
      break;
    case 'accept':
      await verify(j);
      j.status = 'accepted';
      detail = 'Accepted for local release';
      if (
        !b.skills.some(
          (s) =>
            s.employee === j.employee && s.name === j.family + ' preflight',
        )
      )
        b.skills.unshift({
          id: uid(),
          job: j.id,
          employee: j.employee,
          version: 1,
          name: j.family + ' preflight',
        });
      break;
    case 'ship':
      await verify(j);
      j.status = 'shipped';
      j.release = {
        target: 'local',
        digest: j.artifact.digest,
        actor: 'manager',
        at: now(),
      };
      detail = 'Released to the local shelf';
      break;
    case 'archive':
      j.status = 'archived';
      detail = 'Archived';
      break;
  }
  j.revision++;
  j.events.push({ kind: action, detail, actor: 'manager', at: now() });
  b.memory.unshift({
    employee: j.employee,
    kind: j.blocker ? 'reflection' : 'event',
    detail,
    job: j.id,
    at: now(),
  });
  return j;
}

export async function request(route, body) {
  const b = board();
  const [path, query] = route.split('?');
  if (path === 'capabilities') return capabilities();
  if (path === 'state') {
    const employee = new URLSearchParams(query).get('employee') || 'daisy';
    return {
      storage: storage(),
      jobs: b.jobs.map(({ layout, ...j }) =>
        active?.id === j.id ? { ...j, status: 'working' } : j,
      ),
      budget: budget(b),
      profile: profile(employee),
      memory: b.memory.filter((x) => x.employee === employee).slice(0, 10),
      skills: b.skills.filter((x) => x.employee === employee),
      providers: [
        { id: 'local', model: 'Browser', enabled: true, paid: false },
      ],
      planning: active,
    };
  }
  if (path.startsWith('artifact/'))
    return verify(b.jobs.find((j) => j.id === path.slice(9)));
  if (path === 'plan') {
    const { employee } = body;
    const prompt = text(body.prompt),
      family = familyOf(body);
    return {
      plan: {
        id: uid(),
        employee,
        prompt,
        family,
        model: 'Browser checklist',
        steps: [profile(employee).focus, ...steps[family]],
        estimatedMicros: 0,
      },
    };
  }
  check(path === 'command', 'Unknown route');
  return transaction(async (b) => {
    const token = text(body.idempotencyKey, 160),
      hash = await digest(body);
    const seen = b.receipts.find((x) => x.token === token);
    if (seen) {
      check(seen.hash === hash, 'Command key reused');
      return { job: b.jobs.find((j) => j.id === seen.id) || null };
    }
    const job = await command(b, body);
    b.receipts.push({ token, hash, id: job?.id });
    return { job };
  });
}
