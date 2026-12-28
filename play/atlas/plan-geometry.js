// A metre spans 40 drawing units. Furniture origins are their bounding-box centres.
const sizes = {
  desk: [114, 48],
  rack: [40, 76],
  plant: [34, 34],
  sofa: [44, 96],
  meeting: [126, 100],
  book: [90, 30],
  printer: [48, 42],
  tea: [72, 34],
  easel: [66, 46],
  file: [38, 94],
};
export const rooms = [
  [
    'daisy',
    'Engineering',
    60,
    380,
    297,
    [
      ['desk', 214, 161],
      ['rack', 101, 174],
      ['plant', 335, 149],
      ['printer', 100, 265],
    ],
  ],
  [
    'donna',
    'Operations',
    380,
    820,
    454,
    [
      ['desk', 534, 161],
      ['plant', 422, 160],
      ['meeting', 706, 201],
      ['tea', 750, 296],
    ],
  ],
  [
    'henry',
    'Product design',
    820,
    1140,
    909,
    [
      ['desk', 985, 161],
      ['plant', 1097, 151],
      ['easel', 880, 177],
      ['sofa', 1096, 251],
    ],
  ],
  [
    'inez',
    'Research',
    60,
    380,
    287,
    [
      ['desk', 212, 601],
      ['plant', 97, 634],
      ['book', 157, 678],
      ['book', 248, 678],
      ['sofa', 334, 581],
    ],
  ],
  [
    'arthur',
    'Quality assurance',
    380,
    820,
    713,
    [
      ['desk', 629, 601],
      ['plant', 426, 660],
      ['rack', 772, 598],
      ['meeting', 483, 564],
      ['tea', 746, 678],
    ],
  ],
  [
    'nora',
    'Finance',
    820,
    1140,
    1054,
    [
      ['desk', 987, 601],
      ['plant', 1105, 668],
      ['file', 859, 582],
      ['printer', 1091, 566],
      ['book', 991, 678],
    ],
  ],
].map(([id, name, left, right, door, items], i) => {
  const upper = i < 3;
  return {
    id,
    name,
    left,
    right,
    door,
    upper,
    number: '10' + (i + 1),
    wall: upper ? 330 : 450,
    x: items[0][1],
    y: upper ? 222 : 520,
    items: items.map(([type, x, y]) => ({ type, x, y, size: sizes[type] })),
  };
});
const barriers = [];
for (const { left, wall, door, right, items, upper } of rooms) {
  barriers.push(
    [left, wall - 4, door - 38, wall + 4],
    [door + 38, wall - 4, right, wall + 4],
  );
  if (left > 60)
    barriers.push([left - 4, upper ? 66 : 450, left + 4, upper ? 330 : 714]);
  for (const {
    x,
    y,
    size: [w, h],
  } of items)
    barriers.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
}
export function clear(x, y) {
  return (
    x >= 78 &&
    x <= 1122 &&
    y >= 84 &&
    y <= 696 &&
    !barriers.some(
      ([l, t, r, b]) => x > l - 12 && x < r + 12 && y > t - 12 && y < b + 12,
    )
  );
}
const step = 6,
  columns = 200,
  total = columns * 120;
function nearest(x, y) {
  let best = Infinity,
    index = -1;
  for (let a = Math.floor(x / step); a <= Math.ceil(x / step); a++)
    for (let b = Math.floor(y / step); b <= Math.ceil(y / step); b++) {
      const d = Math.hypot(a * step - x, b * step - y);
      if (
        d < best &&
        clear(a * step, b * step) &&
        visible([x, y], [a * step, b * step])
      ) {
        index = a + b * columns;
        best = d;
      }
    }
  return index;
}
const coords = (i) => [(i % columns) * step, Math.floor(i / columns) * step];
let passable;
// Shortest paths on a 6-unit orthogonal lattice, then string-pull to remove staircase motion.
export function route([x, y], dest) {
  if (!clear(...dest)) return [];
  const start = nearest(x, y),
    end = nearest(...dest);
  if (start < 0 || end < 0) return [];
  passable ??= Uint8Array.from({ length: total }, (_, i) =>
    Number(clear(...coords(i))),
  );
  const prev = new Int32Array(total).fill(-1),
    queue = [start];
  prev[start] = start;
  for (let i = 0; i < queue.length && prev[end] < 0; i++) {
    const pos = queue[i];
    for (const next of [pos + 1, pos - 1, pos + columns, pos - columns]) {
      if (!passable[next] || prev[next] >= 0) continue;
      queue.push(next);
      prev[next] = pos;
    }
  }
  if (prev[end] < 0) return [];
  const points = [dest];
  for (let p = end; p !== start; p = prev[p]) points.push(coords(p));
  points.push(coords(start), [x, y]);
  const result = [];
  for (let i = points.length - 1; i > 0;) {
    let j = i - 1;
    while (j > 0 && visible(points[i], points[j - 1])) j--;
    result.push(points[j]);
    i = j;
  }
  return result;
}
// Intersect the motion segment with each expanded obstacle. Sampling can cut a corner.
function visible([x, y], [a, b]) {
  for (const [l, t, r, bot] of barriers) {
    const dx = a - x,
      dy = b - y;
    if (!dx && (x <= l - 12 || x >= r + 12)) continue;
    if (!dy && (y <= t - 12 || y >= bot + 12)) continue;
    const x0 = dx ? (l - 12 - x) / dx : 0,
      x1 = dx ? (r + 12 - x) / dx : 1;
    const y0 = dy ? (t - 12 - y) / dy : 0,
      y1 = dy ? (bot + 12 - y) / dy : 1;
    if (
      Math.max(0, Math.min(x0, x1), Math.min(y0, y1)) <
      Math.min(1, Math.max(x0, x1), Math.max(y0, y1))
    )
      return false;
  }
  return true;
}
