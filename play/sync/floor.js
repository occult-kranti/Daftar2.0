// Only geometry travels over the collaboration channel. Job state, staff
// permissions, spend and evidence never become editable document fields.
const WIDTH = 64,
  HEIGHT = 40,
  roomW = 12,
  roomH = 9;
export const seed = () => ({
  version: 1,
  rooms: Array.from({ length: 6 }, (_, id) => ({
    id,
    x: [12, 26, 40][id % 3],
    y: id < 3 ? 9 : 22,
  })),
  tiles: [],
});
const tileTypes = new Set(['wall', 'door', 'glass', 'floor']);

function at(condition) {
  if (!condition) throw new TypeError('Invalid shared floor');
}
function pos(point, w, h) {
  const { x, y } = point;
  at(
    Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x + w <= WIDTH &&
      y + h <= HEIGHT,
  );
  return { x, y };
}
function intersects(a, b, w, h) {
  return (
    a.x < b.x + roomW && a.x + w > b.x && a.y < b.y + roomH && a.y + h > b.y
  );
}

export function entries(layout) {
  const { rooms, tiles } = layout;
  at(
    layout.version === 1 &&
      Array.isArray(rooms) &&
      rooms.length === 6 &&
      Array.isArray(tiles) &&
      tiles.length <= WIDTH * HEIGHT,
  );
  const result = new Map();
  const anchors = seed().rooms;
  for (const room of rooms) {
    const { id } = room,
      key = 'room:' + id;
    at(Number.isInteger(id) && id >= 0 && id < 6 && !result.has(key));
    const point = pos(room, roomW, roomH);
    // Play v1 keeps six fixed room footprints.
    at(anchors[id].x === point.x && anchors[id].y === point.y);
    result.set(key, { id, ...point });
  }
  for (const tile of tiles) {
    const { type } = tile,
      point = pos(tile, 1, 1),
      key = 'tile:' + point.x + ',' + point.y;
    at(
      tileTypes.has(type) &&
        !result.has(key) &&
        !rooms.some((room) => intersects(point, room, 1, 1)),
    );
    result.set(key, { ...point, type });
  }
  return result;
}
export function snapshot(map) {
  const rooms = [],
    tiles = [];
  for (const [key, v] of map) {
    if (key.startsWith('room:')) rooms.push(v);
    else tiles.push(v);
  }
  rooms.sort((a, b) => a.id - b.id);
  tiles.sort((a, b) => a.y - b.y || a.x - b.x);
  return { version: 1, rooms, tiles };
}
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function changes(oldLayout, newLayout) {
  const old = entries(oldLayout),
    next = entries(newLayout),
    edits = [];
  for (const key of new Set([...old.keys(), ...next.keys()])) {
    const before = old.get(key) ?? null,
      after = next.get(key) ?? null;
    if (!equal(before, after)) edits.push({ key, before, after });
  }
  return edits;
}

// The server admits independent updates against older snapshots but rolls
// back the whole command if even one changed cell was concurrently edited.
export function applyEdits(doc, edits, validate) {
  at(
    Array.isArray(edits) &&
      edits.length > 0 &&
      edits.length <= WIDTH * HEIGHT + 6,
  );
  const floor = doc.getMap('floor');
  const initial = floor.size === 0;
  const next = initial ? entries(seed()) : new Map(floor);
  const touched = new Set();
  for (const { key, before, after } of edits) {
    at(typeof key === 'string' && !touched.has(key) && after !== undefined);
    touched.add(key);
    const existing = next.get(key) ?? null;
    if (!equal(existing, before) && !equal(existing, after)) return 'conflict';
    if (after === null) next.delete(key);
    else next.set(key, after);
  }
  const candidate = snapshot(next);
  const canonical = entries(candidate);
  validate?.(candidate);
  at(canonical.size === next.size);
  for (const [key, item] of next) at(equal(canonical.get(key), item));
  doc.transact(() => {
    for (const key of initial ? canonical.keys() : touched) {
      const item = canonical.get(key);
      if (item) floor.set(key, item);
      else floor.delete(key);
    }
  });
  return 'online';
}
