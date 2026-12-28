export const seed = () => ({
  version: 1,
  rooms: Array.from({ length: 6 }, (_, id) => ({
    id,
    x: 12 + (id % 3) * 14,
    y: 9 + Math.floor(id / 3) * 13,
  })),
  tiles: [],
});
export function place(l, x, y, type) {
  const tiles = l.tiles.filter((t) => t.x !== x || t.y !== y);
  if (type !== 'erase') tiles.push({ x, y, type });
  return { ...l, tiles };
}
import { ROOM_BLOCKS } from './art/index.js';
export const types = ['wall', 'glass', 'door', 'floor', 'erase'];
export const inside = (l, x, y) =>
  l.rooms.some((r) => x >= r.x && y >= r.y && x < r.x + 12 && y < r.y + 9);
export function validate(l) {
  if (
    l.version !== 1 ||
    !Array.isArray(l.rooms) ||
    l.rooms.length !== 6 ||
    seed().rooms.some(({ x, y, id }) => {
      const r = l.rooms[id];
      return r?.id !== id || r.x !== x || r.y !== y;
    }) ||
    !Array.isArray(l.tiles)
  )
    throw Error('Invalid floor');
  for (const { x, y, type } of l.tiles)
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= 64 ||
      y >= 40 ||
      inside(l, x, y) ||
      !types.slice(0, 4).includes(type)
    )
      throw Error('Choose an empty corridor tile');
  return l;
}
export function nav(l) {
  const cells = new Uint8Array(2560);
  for (const { x, y, type } of l.tiles)
    if (['wall', 'glass'].includes(type)) cells[x + y * 64] = 1;
  for (const r of l.rooms)
    for (const [a, b, w, h] of ROOM_BLOCKS)
      for (let j = Math.floor(b / 32); j < Math.ceil((b + h) / 32); j++)
        for (let i = Math.floor(a / 32); i < Math.ceil((a + w) / 32); i++)
          cells[r.x + i + 64 * (r.y + j)] = 1;
  return cells;
}
export function route(l, [sx, sy], [ex, ey], cells = nav(l)) {
  if (
    Math.min(sx, sy, ex, ey) < 0 ||
    Math.max(sx, ex) > 63 ||
    Math.max(sy, ey) > 39
  )
    return [];
  const start = sx + 64 * sy,
    end = ex + 64 * ey;
  const open = new Set([start]),
    cost = new Map([[start, 0]]),
    prev = new Map();
  const score = (k) =>
    cost.get(k) + Math.abs((k % 64) - ex) + Math.abs((k >> 6) - ey);
  while (open.size) {
    let k;
    for (const n of open) if (k === undefined || score(n) < score(k)) k = n;
    open.delete(k);
    if (cells[k]) continue;
    if (k === end) {
      const path = [];
      while (k !== undefined) {
        path.push([k % 64, k >> 6]);
        k = prev.get(k);
      }
      return path.reverse();
    }
    for (const n of [k + 64, k - 64, k + 1, k - 1]) {
      if (
        n < 0 ||
        n >= 2560 ||
        Math.abs((k % 64) - (n % 64)) > 1 ||
        cells[n] ||
        cost.get(n) <= cost.get(k) + 1
      )
        continue;
      cost.set(n, cost.get(k) + 1);
      prev.set(n, k);
      open.add(n);
    }
  }
  return [];
}
// Merge horizontal spans into walkable rectangles and connect touching edges.
export function mesh(cells) {
  const regions = [],
    labels = new Int16Array(2560).fill(-1);
  let last = new Map();
  for (let y = 0; y < 40; y++) {
    const row = new Map();
    for (let x = 0; x < 64;) {
      if (cells[x + y * 64]) {
        x++;
        continue;
      }
      const a = x;
      while (x < 64 && !cells[x + y * 64]) x++;
      const key = a + ',' + x;
      let id = last.get(key);
      if (id === undefined) {
        id = regions.length;
        regions.push({ x: a, y, w: x - a, h: 0, links: new Set() });
      }
      const r = regions[id];
      r.h++;
      row.set(key, id);
      for (let i = a; i < x; i++) {
        const k = i + y * 64,
          up = labels[k - 64];
        labels[k] = id;
        if (up >= 0 && up !== id) {
          r.links.add(up);
          regions[up].links.add(id);
        }
      }
    }
    last = row;
  }
  return { regions, labels };
}
export function inspect(l) {
  validate(l);
  if (
    l.tiles.length > 2560 ||
    new Set(l.tiles.map((t) => t.x + t.y * 64)).size !== l.tiles.length
  )
    throw Error('Duplicate or excessive tiles');
  const cells = nav(l),
    { regions, labels } = mesh(cells);
  const start = labels[32 + 64 * 20],
    seen = new Set([start]);
  if (start < 0) throw Error('Keep the entrance clear');
  for (const id of seen) for (const n of regions[id].links) seen.add(n);
  for (const r of l.rooms)
    if (!seen.has(labels[r.x + 6 + (r.y + 5) * 64]))
      throw Error('Keep all desks reachable');
  const links = l.tiles.filter(
    (t) =>
      t.type === 'floor' &&
      l.rooms.some((r) => t.y === r.y + 9 && [5, 6].includes(t.x - r.x)),
  );
  return { cells, regions, bonus: Math.min(0.2, links.length * 0.02) };
}
