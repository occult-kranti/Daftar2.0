import { zipSync, strToU8 } from 'fflate';
export function history(op, value) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('daftar-studio', 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore('runs', { keyPath: 'id' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        t = db.transaction('runs', op === 'getAll' ? 'readonly' : 'readwrite'),
        s = t.objectStore('runs');
      const query = op === 'getAll' ? s.getAll() : s[op](value);
      t.oncomplete = () => {
        db.close();
        resolve(query.result);
      };
      t.onabort = () => {
        db.close();
        reject(t.error);
      };
    };
  });
}
export function filesFor(run, include = false) {
  if (!run?.text) return [];
  const files = [{ path: 'delivery.' + run.format, content: run.text }];
  if (include) {
    const notes = new Map();
    for (const item of run.events.filter((e) => e.type === 'complete')) {
      if (!notes.has(item.employee)) notes.set(item.employee, []);
      notes
        .get(item.employee)
        .push(
          '## Phase ' +
            item.phase +
            ' · Round ' +
            item.round +
            ' · ' +
            item.kind +
            '\n\n' +
            item.text,
        );
    }
    for (const [employee, entries] of notes)
      files.push({
        path: 'handoffs/' + employee + '.md',
        content: entries.join('\n\n'),
      });
  }
  return files;
}
export function download(files, archive = false) {
  const a = document.createElement('a');
  const data = archive
    ? zipSync(
        Object.fromEntries(files.map((f) => [f.path, strToU8(f.content)])),
      )
    : files[0].content;
  const href = URL.createObjectURL(
    new Blob([data], {
      type: archive ? 'application/zip' : 'application/octet-stream',
    }),
  );
  a.href = href;
  a.download = archive ? 'daftar-delivery.zip' : files[0].path;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
