import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as Y from 'yjs';
import { entries, snapshot } from './floor.js';

export const COMMENT_LIMIT = 100;
export function openStore(
  path = '.sites-runtime/shared-floor.sqlite',
  validate,
) {
  if (path !== ':memory:')
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(
    'CREATE TABLE IF NOT EXISTS play_floor(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)',
  );
  const put = db.prepare(
    'INSERT OR REPLACE INTO play_floor (id,data) VALUES(1,?)',
  );
  const get = db.prepare('SELECT data FROM play_floor WHERE id=1');
  return {
    close: () => db.close(),
    save(doc) {
      // A single SQLite statement commits geometry and comments together.
      // Save canonical values, never replay arbitrary client Yjs bytes.
      const floor = doc.getMap('floor');
      put.run(
        JSON.stringify({
          layout: floor.size ? snapshot(floor) : null,
          comments: doc.getArray('comments').toArray(),
        }),
      );
    },
    load() {
      const doc = new Y.Doc();
      const row = get.get();
      if (row) {
        const { layout, comments } = JSON.parse(row.data);
        doc.transact(() => {
          if (layout) {
            validate?.(layout);
            for (const [key, item] of entries(layout))
              doc.getMap('floor').set(key, item);
          }
          if (!Array.isArray(comments) || comments.length > COMMENT_LIMIT)
            throw Error('Invalid floor history');
          doc.getArray('comments').insert(0, comments);
        });
      }
      return doc;
    },
  };
}
