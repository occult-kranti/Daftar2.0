import { boardNotes, reportedUsage } from './context.mjs';
import { missionAccess, githubTransport } from './vault.mjs';
import { roles, promptFor } from '../studio/prompts.mjs';
import { review } from '../studio/quality.js';
import { parseBoard, blank, newCard } from '../studio/board.js';
import { publishRun } from './github.mjs';
export const ids = Object.keys(roles);
export function must(condition, message, status = 400) {
  if (!condition) throw Object.assign(Error(message), { status });
}
export function sql(db, query, ...args) {
  const stmt = db.prepare(query);
  return args.length ? stmt.bind(...args) : stmt;
}
export async function rows(db, query, ...args) {
  return (await sql(db, query, ...args).all()).results;
}
export const LIMIT = 800000;
export function validBoard(board) {
  const body = JSON.stringify(board);
  must(
    new TextEncoder().encode(body).length < LIMIT,
    'Cloud boards hold up to 800 KB. Export or trim this board.',
  );
  try {
    return JSON.stringify(parseBoard(body));
  } catch {
    must(false, 'Invalid board');
  }
}
export function settings(data) {
  const { agents, brief, phases, rounds, format, provider } = data;
  must(
    typeof brief === 'string' && brief.trim() && brief.length <= 4000,
    'Enter a brief of 1–4000 characters.',
  );
  must(
    Array.isArray(agents) &&
      agents.length >= 2 &&
      agents.length <= 5 &&
      new Set(agents).size === agents.length &&
      agents.every((a) => ids.includes(a) && a !== 'donna'),
    'Choose 2 to 5 different employees.',
  );
  must(
    Number.isInteger(phases) &&
      phases > 0 &&
      phases <= 12 &&
      Number.isInteger(rounds) &&
      rounds > 0 &&
      rounds <= 5,
    'Use up to 12 phases and 5 rounds.',
  );
  must(
    typeof format === 'string' && /^[a-z0-9]{1,12}$/.test(format),
    'Use a text file extension.',
  );
  must(
    ['openai', 'anthropic', 'mixed', 'local'].includes(provider),
    'Choose a supported server model.',
  );
  return { agents, brief: brief.trim(), phases, rounds, format, provider };
}
export function stepAt(spec, cursor) {
  const people = [...spec.agents, 'donna'];
  const pass = Math.floor(cursor / people.length);
  const employee = people[cursor % people.length];
  return {
    employee,
    phase: Math.floor(pass / spec.rounds) + 1,
    round: (pass % spec.rounds) + 1,
    provider:
      spec.provider === 'mixed'
        ? employee === 'donna'
          ? 'openai'
          : 'anthropic'
        : spec.provider,
  };
}
export async function readBoard(db, project, employee) {
  must(ids.includes(employee), 'Unknown employee.');
  const row = await sql(
    db,
    'SELECT body,version FROM boards WHERE project=? AND employee=?',
    project,
    employee,
  ).first();
  return row
    ? { board: JSON.parse(row.body), version: row.version }
    : { board: null, version: 0 };
}
export function boardStatement(db, project, employee, board, version) {
  must(
    ids.includes(employee) && Number.isSafeInteger(version) && version >= 0,
    'Invalid board version.',
  );
  const body = validBoard(board);
  return version === 0
    ? sql(
        db,
        'INSERT OR IGNORE INTO boards VALUES(?,?,1,?)',
        project,
        employee,
        body,
      )
    : sql(
        db,
        'UPDATE boards SET body=?, version=version+1 WHERE project=? AND employee=? AND version=?',
        body,
        project,
        employee,
        version,
      );
}
async function briefReport(db, project) {
  const info = await sql(
    db,
    'SELECT p.name,c.name company,c.ceo FROM projects p JOIN companies c ON c.id=p.company WHERE p.id=?',
    project,
  ).first();
  const tasks = await rows(
    db,
    "SELECT json_extract(spec,'$.brief') brief,state,cursor,total FROM missions WHERE project=? AND json_extract(spec,'$.provider')!='report' ORDER BY created DESC LIMIT 40",
    project,
  );
  const notes = await rows(
    db,
    "SELECT employee,json_array_length(body,'$.items') items FROM boards WHERE project=?",
    project,
  );
  return [
    '# ' + info.name,
    info.company + ' · CEO ' + info.ceo,
    '## Recent assignments',
    ...tasks.map(
      (t) =>
        '- ' +
        t.state +
        ' (' +
        t.cursor +
        '/' +
        t.total +
        ') · ' +
        t.brief.slice(0, 160),
    ),
    !tasks.length ? 'No AI assignments yet.' : '',
    '## Board inventory',
    ...notes.map((b) => '- ' + b.employee + ' · ' + b.items + ' items'),
    !notes.length ? 'No board entries yet.' : '',
  ].join('\n');
}
export async function enqueue(db, project, id, spec) {
  const total =
    spec.provider === 'report'
      ? 1
      : spec.phases * spec.rounds * (spec.agents.length + 1);
  const now = Date.now();
  const result = await sql(
    db,
    "INSERT OR IGNORE INTO missions(id,project,spec,state,total,created,updated) VALUES(?,?,?,'queued',?,?,?)",
    id,
    project,
    JSON.stringify(spec),
    total,
    now,
    now,
  ).run();
  if (!result.meta.changes) {
    const prior = await sql(
      db,
      'SELECT project,spec FROM missions WHERE id=?',
      id,
    ).first();
    must(
      prior?.project === project && prior.spec === JSON.stringify(spec),
      'Conflicting request ID.',
      409,
    );
  }
  return { id, total };
}
const safeError = (e) =>
  e.status
    ? e.message
    : 'The worker stopped. Check usage and repository state before retrying.';
async function pin(db, m, lease, spec) {
  const latest = await rows(
    db,
    'SELECT employee,text FROM handoffs WHERE mission=? ORDER BY step DESC LIMIT ?',
    m.id,
    spec.agents.length + 1,
  );
  // Board updates run in one transaction. Each SELECT is conditional on current versions.
  const statements = [],
    guards = [],
    args = [];
  for (const row of latest) {
    const { board: prev, version } = await readBoard(
      db,
      m.project,
      row.employee,
    );
    const board = prev || blank();
    board.items.push(newCard(board, row.text, board.items.length % 4));
    const body = validBoard(board);
    guards.push(
      'coalesce((SELECT version FROM boards WHERE project=? AND employee=?),0)=?',
    );
    args.push(m.project, row.employee, version);
    statements.push(
      sql(
        db,
        `INSERT INTO boards(project,employee,version,body)
  SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM missions WHERE id=? AND lease=? AND pinned=1)
  ON CONFLICT(project,employee) DO UPDATE SET body=excluded.body,version=excluded.version`,
        m.project,
        row.employee,
        version + 1,
        body,
        m.id,
        lease,
      ),
    );
  }
  must(guards.length, 'No handoffs to save.');
  const [result] = await db.batch([
    sql(
      db,
      'UPDATE missions SET pinned=1 WHERE id=? AND lease=? AND pinned=0 AND ' +
        guards.join(' AND '),
      m.id,
      lease,
      ...args,
    ),
    ...statements,
  ]);
  must(
    result.meta.changes,
    'Board changed during delivery. Retry to merge with the latest board.',
    409,
  );
}
// Only the internal scheduler may sweep every project. An HTTP operation
// recovers the selected job or the signed-in owner's catalog and nothing else.
export async function recoverExpired(
  db,
  { id, owner, project } = {},
  now = Date.now(),
) {
  const filters = [],
    params = [now, now];
  if (id !== undefined) {
    filters.push('id=?');
    params.push(id);
  }
  if (project !== undefined) {
    filters.push('project=?');
    params.push(project);
  }
  if (owner !== undefined) {
    filters.push(
      'project IN (SELECT p.id FROM projects p JOIN companies c ON c.id=p.company WHERE c.owner=?)',
    );
    params.push(owner);
  }
  // A missing model response may already have been billed. A delivery uses
  // idempotent board pins and a deterministic Git branch, so it can resume.
  return sql(
    db,
    `UPDATE missions SET
    issue=CASE WHEN state='running' THEN 'Turn interrupted. Review provider usage before resuming.' ELSE NULL END,
    state=CASE WHEN state='running' THEN 'blocked' ELSE 'queued' END,
    updated=?,lease=NULL,expires=0
    WHERE state IN ('running','delivering') AND expires<=?${filters.length ? ' AND ' + filters.join(' AND ') : ''}`,
    ...params,
  ).run();
}
export async function tick(env, generate, { id, git = publishRun } = {}) {
  const db = env.DB;
  const now = Date.now(),
    lease = crypto.randomUUID();
  await recoverExpired(db, { id }, now);
  // Never replay an ambiguous upstream error. Only resume the office's own
  // pre-transmission allowance check at the next UTC day boundary.
  await sql(
    db,
    "UPDATE missions SET state='queued',issue=NULL,expires=0 WHERE state='waiting' AND expires<=? AND (? IS NULL OR id=?)",
    now,
    id ?? null,
    id ?? null,
  ).run();
  const m = await sql(
    db,
    `UPDATE missions SET state=CASE WHEN cursor=total THEN 'delivering' ELSE 'running' END,lease=?,expires=?,updated=?
 WHERE id=(SELECT id FROM missions WHERE state='queued' AND (? IS NULL OR id=?) ORDER BY updated,id LIMIT 1) RETURNING *`,
    lease,
    now + 135000,
    now,
    id ?? null,
    id ?? null,
  ).first();
  if (!m) return { worked: false };
  try {
    const spec = JSON.parse(m.spec);
    if (m.cursor < m.total) {
      const { employee, phase, round, provider } = stepAt(spec, m.cursor);
      const begin = Date.now();
      let result;
      if (provider === 'report')
        result = { text: await briefReport(db, m.project) };
      else {
        const n = spec.agents.length + 1,
          base = m.cursor - (m.cursor % n);
        const history = await rows(
          db,
          'SELECT step,employee,text FROM handoffs WHERE mission=? AND step>=? ORDER BY step',
          m.id,
          Math.max(0, base - n),
        );
        const previous = {},
          reports = {};
        for (const h of history)
          (h.step >= base ? reports : previous)[h.employee] = h.text;
        const notes = async (id) =>
          boardNotes((await readBoard(db, m.project, id)).board);
        const board = spec.notes ? await notes(employee) : '';
        const sharedBoard =
          spec.notes && employee !== 'donna' ? await notes('donna') : '';
        const prompt = promptFor({
          ...spec,
          employee,
          phase,
          round,
          participants: spec.agents,
          previous,
          reports,
          board,
          sharedBoard,
          goal: spec.goals?.[phase - 1],
        });
        const scoped =
          env.DAFTAR_PUBLIC === '1'
            ? await missionAccess(env, m, spec)
            : undefined;
        result = await generate({ provider, employee, ...prompt }, scoped);
      }
      const duration = Date.now() - begin;
      must(
        duration < 120000,
        'Turn exceeded 120 seconds. Check provider usage.',
      );
      must(
        typeof result.text === 'string' &&
          result.text.trim() &&
          result.text.length <= 32768,
        'Empty or oversized handoff.',
      );
      const next = m.cursor + 1,
        final = next === m.total;
      const checks = final ? review(result.text, spec.brief, spec.format) : [];
      const [saved] = await db.batch([
        sql(
          db,
          `INSERT INTO handoffs SELECT id,cursor,?,?,?,?,?,?,? FROM missions WHERE id=? AND lease=? AND state='running'`,
          employee,
          phase,
          round,
          result.text,
          provider,
          duration,
          JSON.stringify(reportedUsage(result.usage) || null),
          m.id,
          lease,
        ),
        sql(
          db,
          `UPDATE missions SET cursor=?,state=?,output=?,updated=?,issue=?,lease=NULL,expires=0 WHERE id=? AND lease=? AND state='running'`,
          next,
          checks.length ? 'review' : 'queued',
          final ? result.text : null,
          Date.now(),
          checks.join(' ') || null,
          m.id,
          lease,
        ),
      ]);
      return { worked: !!saved.meta.changes };
    }
    if (!m.pinned) await pin(db, m, lease, spec);
    let receipt = null;
    if (spec.target) {
      try {
        const shared = env.DAFTAR_PUBLIC === '1';
        const destination = shared ? await missionAccess(env, m, spec) : env;
        must(
          !shared || spec.target.private === true,
          'Private repository required.',
          403,
        );
        receipt = await git(
          destination,
          {
            id: m.id,
            target: spec.target,
            files: [{ path: 'delivery.' + spec.format, content: m.output }],
          },
          shared ? githubTransport(destination, env.githubFetch) : undefined,
        );
      } catch {
        must(
          false,
          'Branch not confirmed. Check credentials, repository visibility, files and base revision before retrying.',
        );
      }
    }
    await sql(
      db,
      "UPDATE missions SET state='done',lease=NULL,issue=NULL,receipt=?,updated=? WHERE id=? AND lease=?",
      receipt ? JSON.stringify(receipt) : null,
      Date.now(),
      m.id,
      lease,
    ).run();
    return { worked: true };
  } catch (e) {
    if (
      e.status === 429 &&
      e.message === 'Daily provider turn limit reached.'
    ) {
      const reset = (Math.floor(Date.now() / 86400000) + 1) * 86400000;
      await sql(
        db,
        "UPDATE missions SET state='waiting',lease=NULL,issue=?,updated=?,expires=? WHERE id=? AND lease=?",
        'Daily office limit reached. Resumes after midnight UTC.',
        Date.now(),
        reset,
        m.id,
        lease,
      ).run();
      return { worked: false, waiting: true };
    }
    await sql(
      db,
      "UPDATE missions SET state='blocked',lease=NULL,issue=?,updated=? WHERE id=? AND lease=?",
      safeError(e),
      Date.now(),
      m.id,
      lease,
    ).run();
    return { worked: false, blocked: true };
  }
}
