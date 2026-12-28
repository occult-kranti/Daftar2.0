// Small D1-compatible wrapper around one durable Node 24 database.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, openSync, closeSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

const execute = Symbol('execute');
export function database(
  path = process.env.DAFTAR_DIRECTOR_DB ||
    join(homedir(), '.daftar', 'director.sqlite'),
) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    closeSync(openSync(path, 'a', 0o600));
  }
  const sqlite = new DatabaseSync(path);
  try {
    sqlite.exec(
      'PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE;',
    );
    sqlite.exec(
      'CREATE TABLE IF NOT EXISTS panel_usage(day TEXT PRIMARY KEY,calls INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS director_schema(version INTEGER PRIMARY KEY)',
    );
    if (
      !sqlite
        .prepare('SELECT version FROM director_schema WHERE version=1')
        .get()
    ) {
      sqlite.exec(
        readFileSync(
          join(process.cwd(), 'play/director/0001_director.sql'),
          'utf8',
        ),
      );
      sqlite.exec('INSERT INTO director_schema VALUES(1)');
    }
    sqlite.exec('COMMIT');
  } catch (error) {
    if (sqlite.isTransaction) sqlite.exec('ROLLBACK');
    sqlite.close();
    throw error;
  }
  const stats = sqlite.prepare(
    'SELECT total_changes() AS total,changes() AS changes,last_insert_rowid() AS last_row_id',
  );
  function prepare(query, args = []) {
    return {
      bind(...params) {
        return prepare(query, params);
      },
      [execute]() {
        const statement = sqlite.prepare(query);
        const before = stats.get().total;
        const results = statement.all(...args).map((row) => ({ ...row }));
        const after = stats.get();
        const rows_written = after.total - before;
        return {
          results,
          success: true,
          meta: {
            rows_read: results.length,
            rows_written,
            changes: rows_written ? after.changes : 0,
            last_row_id: after.last_row_id,
          },
        };
      },
      async first(column) {
        const row = this[execute]().results[0];
        if (!row) return null;
        if (column === undefined) return row;
        if (!Object.hasOwn(row, column)) throw Error('Unknown result column');
        return row[column];
      },
      async all() {
        return this[execute]();
      },
      async run() {
        return this[execute]();
      },
    };
  }
  return {
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = statements.map((statement) => statement[execute]());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(query) {
      sqlite.exec(query);
    },
    close() {
      sqlite.close();
    },
  };
}
