// The Site owner may preauthorize ONE specific assignment via secret configuration.
// No prompt, repo, recipient, approval, or model is accepted from service requests.
import { must, sql, rows, readBoard, settings, enqueue } from './queue.mjs';
const uuid = (value) =>
  typeof value === 'string' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const pending = 'inbox:owner';
export async function collect(env, identity, email) {
  if (
    !identity ||
    !env.DAFTAR_INBOX ||
    !email ||
    email.trim().toLowerCase() !== env.DAFTAR_INBOX.toLowerCase()
  )
    return;
  await sql(
    env.DB,
    'UPDATE OR IGNORE companies SET owner=? WHERE owner=?',
    'user:' + identity,
    pending,
  ).run();
}
export async function commission(env, op, data, config, wake) {
  const db = env.DB;
  must(env.DAFTAR_ORDER && env.DAFTAR_INBOX, 'No assignment configured.', 403);
  const order = JSON.parse(env.DAFTAR_ORDER);
  // Require a short validity window even when the host takes time to
  // propagate secret removals to already-warm instances.
  const now = Date.now();
  must(
    Number.isSafeInteger(order.issuedAt) &&
      order.issuedAt <= now &&
      now - order.issuedAt < 3600000,
    'Assignment closed.',
    403,
  );
  const { company, project, id, token, repo, branch } = order;
  must(
    typeof token === 'string' &&
      token.length >= 32 &&
      token === data.token &&
      [company, project, id].every(uuid),
    'Assignment unavailable.',
    403,
  );
  const spec = settings(order);
  must(
    order.approved === true &&
      spec.provider === 'openai' &&
      spec.phases === 1 &&
      spec.rounds === 1 &&
      config.providers.includes('openai'),
    'Approval required.',
    403,
  );
  if (op === 'dispatch') {
    // Atomic creation and deterministic mission ID make a replay harmless.
    await db.batch([
      sql(
        db,
        'INSERT OR IGNORE INTO companies VALUES (?,?,?,?,?)',
        company,
        pending,
        order.companyName,
        'You',
        now,
      ),
      sql(
        db,
        'INSERT OR IGNORE INTO projects SELECT ?,id,?,? FROM companies WHERE id=?',
        project,
        order.projectName,
        now,
        company,
      ),
    ]);
    const result = await enqueue(db, project, id, spec);
    wake(id);
    return result;
  }
  const job = await sql(
    db,
    'SELECT state,cursor,total,created,updated,issue,pinned,receipt,spec FROM missions WHERE id=? AND project=?',
    id,
    project,
  ).first();
  must(job && job.spec === JSON.stringify(spec), 'Unknown assignment.', 404);
  if (op === 'receipt') {
    must(
      job.state === 'done' &&
        /^[a-f0-9]{40}$/.test(data.sha) &&
        /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo) &&
        /^donna\/[a-zA-Z0-9_.-]+$/.test(branch),
      'Invalid external Git receipt.',
      400,
    );
    const receipt = JSON.stringify({
      source: 'external',
      sha: data.sha,
      url: 'https://github.com/' + repo + '/tree/' + branch,
    });
    const r = await sql(
      db,
      'UPDATE missions SET receipt=? WHERE id=? AND (receipt IS NULL OR receipt=?)',
      receipt,
      id,
      receipt,
    ).run();
    must(r.meta.changes, 'Different receipt already recorded.', 409);
    return { saved: true };
  }
  const { spec: _, ...status } = job;
  if (job.state !== 'done') return status;
  const handoffs = await rows(
    db,
    'SELECT employee,text,provider,duration,usage FROM handoffs WHERE mission=? ORDER BY step',
    id,
  );
  // Report only records from this assignment. Boards may also have private annotations.
  const boards = [];
  for (const row of handoffs) {
    const { board, version } = await readBoard(db, project, row.employee);
    boards.push({
      name: row.employee,
      version,
      hasOutput: board?.items.some((item) => item.text === row.text) || false,
    });
  }
  return { ...status, handoffs, boards };
}
