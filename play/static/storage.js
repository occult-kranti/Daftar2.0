// One board per origin + deployment path. No requests reach the Node workspace.
const key =
  'daftar.portable.v2:' +
  (globalThis.location?.pathname || '/').replace(/index\.html$/, '');
let volatile,
  queue = Promise.resolve();
function read() {
  if (volatile !== undefined) return volatile;
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    volatile = null;
    return null;
  }
}
function decode(raw) {
  if (raw === null || raw === undefined)
    return {
      version: 2,
      jobs: [],
      limit: 0,
      skills: [],
      receipts: [],
      memory: [],
    };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {}
  if (
    data?.version !== 2 ||
    !['jobs', 'skills', 'receipts', 'memory'].every((s) =>
      Array.isArray(data[s]),
    ) ||
    !Number.isSafeInteger(data.limit) ||
    data.limit < 0
  )
    throw Error(
      'The stored board could not be read. Export or recover the original browser data before continuing.',
    );
  return data;
}
export function board() {
  return decode(read());
}
export function storage() {
  return volatile === undefined ? 'localStorage' : 'memory';
}
export function transaction(fn) {
  async function write() {
    const raw = read();
    const data = decode(raw);
    const result = await fn(data);
    data.receipts = data.receipts.slice(-512);
    data.memory = data.memory.slice(0, 300);
    const serialized = JSON.stringify(data);
    if (read() !== raw)
      throw Error('Board changed in another tab. Refresh and retry.');
    if (volatile !== undefined) volatile = serialized;
    else
      try {
        globalThis.localStorage.setItem(key, serialized);
      } catch {
        throw Error(
          'Unable to save this board. Check browser storage space and permissions.',
        );
      }
    return result;
  }
  if (globalThis.navigator?.locks?.request)
    return navigator.locks.request(key, write);
  const work = queue.then(write);
  queue = work.catch(() => {});
  return work;
}
