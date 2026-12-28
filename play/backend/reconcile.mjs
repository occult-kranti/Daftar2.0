import { recordReceipt } from './paid.mjs';
import { settle } from './ledger.mjs';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';

// Operator-only utility. Reconciliation always requires a separate billing record.
export function reconcile(db, workspace, id, attempt, receipt, micros) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT data FROM jobs WHERE workspace=? AND id=?')
      .get(workspace, id);
    if (!row) throw new Error('Order not found');
    const job = JSON.parse(row.data);
    if (
      !['blocked', 'archived'].includes(job.status) ||
      !['anthropic', 'openai'].includes(job.provider) ||
      job.usage?.reconciliation !== 'pending' ||
      job.usage.attemptId !== attempt
    )
      throw new Error('Order is not awaiting this receipt');
    recordReceipt(db, job.provider, receipt, attempt);
    settle(db, workspace, attempt, micros);
    job.usage = {
      ...job.usage,
      settledMicros: micros,
      reservedMicros: 0,
      reconciliation: 'settled',
      providerRequestId: receipt,
    };
    job.revision++;
    job.blocker = 'Billing reconciled. Redraft to submit a new request.';
    job.events.push({
      kind: 'reconciled',
      actor: 'operator',
      at: new Date().toISOString(),
      usage: job.usage,
      detail: job.blocker,
    });
    db.prepare('UPDATE jobs SET data=? WHERE workspace=? AND id=?').run(
      JSON.stringify(job),
      workspace,
      id,
    );
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [path, workspace, id, attempt, receipt, micros] = process.argv.slice(2);
  if (!existsSync(path) || !/^\d+$/.test(micros))
    throw new Error('Expected database workspace job attempt receipt micros');
  const db = new DatabaseSync(path);
  try {
    reconcile(db, workspace, id, attempt, receipt, Number(micros));
  } finally {
    db.close();
  }
}
