// Sizes include the gutter. A card's stored coordinate is its top left.
export const width = 312,
  height = 236;
const dx = width + 20,
  dy = height + 20;
export const topLeft = ({ x, y }) => ({
  x: Math.round(x - width / 2),
  y: Math.round(y - height / 2),
});
export const jobKey = (job) => (job.device ? 'device:' : 'job:') + job.id;
export function positions(storageKey) {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return Object.fromEntries(
      Object.entries(entries).filter(
        ([id, p]) =>
          /^(job|device):/.test(id) &&
          Number.isSafeInteger(p?.x) &&
          Number.isSafeInteger(p?.y),
      ),
    );
  } catch {
    return {};
  }
}
// Find free slots close to the user's view without moving existing cards.
export function freeSlots(occupied, center, narrow = false) {
  const origin = topLeft(center);
  const taken = new Set();
  for (const item of occupied) {
    const x = (item.x - origin.x) / dx,
      y = (item.y - origin.y) / dy;
    for (let i = Math.floor(x); i <= Math.ceil(x); i++)
      for (let j = Math.floor(y); j <= Math.ceil(y); j++)
        taken.add(i + ',' + j);
  }
  let n = 0;
  return () => {
    for (;;) {
      if (narrow && n < 5) {
        const j = [0, 1, -1, 2, -2][n++],
          key = '0,' + j;
        if (taken.has(key)) continue;
        taken.add(key);
        return { x: origin.x, y: origin.y + j * dy };
      }
      const slot = n++ - (narrow ? 5 : 0);
      const ring = Math.ceil((Math.sqrt(slot + 1) - 1) / 2);
      let i = 0,
        j = 0;
      if (ring) {
        const side = 2 * ring,
          d = slot - (side - 1) ** 2;
        if (d < side) {
          i = ring;
          j = d - ring + 1;
        } else if (d < side * 2) {
          i = ring - 1 - (d - side);
          j = ring;
        } else if (d < side * 3) {
          i = -ring;
          j = ring - 1 - (d - 2 * side);
        } else {
          i = d - 3 * side - ring + 1;
          j = -ring;
        }
      }
      if (!taken.has(i + ',' + j))
        return { x: origin.x + i * dx, y: origin.y + j * dy };
    }
  };
}
export function arrange(jobs, notes, saved, center, narrow = false) {
  const next = {},
    missing = [];
  for (const job of jobs) {
    const key = jobKey(job);
    if (saved[key]) next[key] = saved[key];
    else missing.push(key);
  }
  const slot = freeSlots([...notes, ...Object.values(next)], center, narrow);
  for (const id of missing) next[id] = slot();
  return next;
}
const states = {
  queued: 'Queued',
  running: 'Running',
  waiting: 'Waiting',
  delivering: 'Delivering',
  blocked: 'Blocked',
  review: 'Review',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Stopped',
};
export function progress(job) {
  const total = Math.max(0, Number(job.total) || 0);
  const cursor = Math.max(0, Math.min(total, Number(job.cursor) || 0));
  const percent =
    job.state === 'done' ? 100 : total ? Math.round((100 * cursor) / total) : 0;
  return {
    label: states[job.state] || job.status || job.state,
    percent,
    cursor,
    total,
  };
}
