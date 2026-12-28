import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

export function open(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS notes(
    id TEXT PRIMARY KEY, workspace TEXT, employee TEXT, job TEXT,
    kind TEXT, detail TEXT, importance REAL, at INTEGER)`);
  db.exec(`PRAGMA busy_timeout=2500;
    CREATE INDEX IF NOT EXISTS recent ON notes(workspace,employee,at);
    CREATE INDEX IF NOT EXISTS receipt ON notes(workspace,employee,job);
    CREATE UNIQUE INDEX IF NOT EXISTS active_skill ON notes(workspace,employee,detail) WHERE kind='skill';`);
  return db;
}

export function remember(
  db,
  workspace,
  employee,
  job,
  kind,
  detail,
  importance = 0.4,
) {
  const id = randomUUID();
  db.prepare('INSERT INTO notes VALUES(?,?,?,?,?,?,?,?)').run(
    id,
    workspace,
    employee,
    job,
    kind,
    detail.slice(0, 512),
    importance,
    Date.now(),
  );
  return id;
}

const identities = {
  daisy: [
    'Reproduce before editing',
    0.2,
    'Engineering',
    'Name the affected component and test a small change.',
  ],
  arthur: [
    'Look for a counterexample',
    0.1,
    'QA',
    'Check the expected result and an edge case.',
  ],
  henry: [
    'Check input timing',
    0.35,
    'Product Design',
    'Describe the user need and the interaction.',
  ],
  inez: [
    'Check sources and caveats',
    0.2,
    'Research',
    'Separate observations from inferences.',
  ],
  nora: [
    'Reconcile amounts and assumptions',
    0.1,
    'Finance',
    'Show currency, period and assumptions.',
  ],
  donna: [
    'Route to an accountable owner',
    0.15,
    'Operations',
    'Identify the next owner and decision.',
  ],
};

export function profile(employee) {
  if (!Object.hasOwn(identities, employee)) throw new Error('Unknown employee');
  const [focus, temperature, department, guidance] = identities[employee];
  return {
    name: employee[0].toUpperCase() + employee.slice(1),
    focus,
    temperature,
    department,
    guidance,
  };
}

export function reflect(db, workspace, employee, job, cause, correction) {
  return remember(
    db,
    workspace,
    employee,
    job,
    'reflection',
    cause + ' → ' + correction,
    0.95,
  );
}

export function learn(db, workspace, employee, job, name) {
  const existing = skills(db, workspace, employee).find((s) => s.name === name);
  if (existing) return existing.id;
  return remember(db, workspace, employee, job, 'skill', name, 1);
}

export function skills(db, workspace, employee) {
  return db
    .prepare(
      "SELECT id,detail AS name,job,1 AS version FROM notes WHERE workspace=? AND employee=? AND kind='skill' ORDER BY at DESC LIMIT 32",
    )
    .all(workspace, employee);
}

export function retire(db, workspace, employee, id) {
  return db
    .prepare(
      "UPDATE notes SET kind='retired' WHERE workspace=? AND employee=? AND id=? AND kind='skill'",
    )
    .run(workspace, employee, id).changes;
}

export function recall(db, workspace, employee, query = '') {
  const tokens = new Set(
    query
      .slice(0, 512)
      .toLowerCase()
      .match(/[\p{L}\d]+/gu),
  );
  const now = Date.now();
  const candidates = db
    .prepare(
      "SELECT * FROM notes WHERE workspace=? AND employee=? AND kind IN ('event','reflection','handoff','review') ORDER BY at DESC,rowid DESC LIMIT 100",
    )
    .all(workspace, employee);
  for (const n of candidates) {
    const relevance =
      [...tokens].filter((t) => n.detail.toLowerCase().includes(t)).length /
      (tokens.size || 1);
    n.score =
      0.5 * relevance +
      0.3 * n.importance +
      0.2 * Math.exp(-Math.max(0, now - n.at) / 86400000);
  }
  let reflections = 0;
  return candidates
    .sort((a, b) => b.score - a.score)
    .filter((n) => n.kind !== 'reflection' || ++reflections <= 2)
    .slice(0, 10);
}

export function archiveNotes(db, workspace, employee, job) {
  return db
    .prepare(
      'SELECT * FROM notes WHERE workspace=? AND employee=? AND job=? ORDER BY at DESC,rowid DESC LIMIT 100',
    )
    .all(workspace, employee, job);
}

export function invalidate(db, workspace, employee, job) {
  return db
    .prepare('DELETE FROM notes WHERE workspace=? AND employee=? AND job=?')
    .run(workspace, employee, job).changes;
}
