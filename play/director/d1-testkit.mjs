// Minimal test-only D1 adapter. The SQL is the same SQL the worker runs.
// One connection and synchronous SQLite batches preserve atomicity between awaits.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const migration = ['0001_director', '0002_accounts', '0003_connections']
  .map((name) =>
    readFileSync(new URL('./' + name + '.sql', import.meta.url), 'utf8'),
  )
  .join('\n');
const execute = Symbol('execute');

export function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(
    'PRAGMA foreign_keys=ON; CREATE TABLE panel_usage(day TEXT PRIMARY KEY, calls INTEGER NOT NULL);',
  );
  sqlite.exec(migration);
  const stats = sqlite.prepare(
    'SELECT total_changes() AS total,changes() AS changes,last_insert_rowid() AS last_row_id',
  );
  function prepare(query, params = []) {
    return {
      bind(...args) {
        return prepare(query, args);
      },
      [execute]() {
        const s = sqlite.prepare(query);
        const before = stats.get();
        const results = s.all(...params).map((row) => ({ ...row }));
        const after = stats.get();
        const rows_written = after.total - before.total;
        return {
          success: true,
          results,
          meta: {
            changes: rows_written ? after.changes : 0,
            last_row_id: after.last_row_id,
            rows_read: results.length,
            rows_written,
          },
        };
      },
      async first(column) {
        const row = this[execute]().results[0];
        if (!row) return null;
        if (column === undefined) return row;
        if (!Object.hasOwn(row, column))
          throw Error('Unknown column: ' + column);
        return row[column];
      },
      async run() {
        return this[execute]();
      },
      async all() {
        return this[execute]();
      },
    };
  }
  return {
    sqlite,
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = statements.map((stmt) => stmt[execute]());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
    close() {
      sqlite.close();
    },
  };
}
