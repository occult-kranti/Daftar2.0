// One board per local browser and employee. Drawings stay out of text prompts.
export const paper = ['#ffe49a', '#bcebd9', '#fecab1', '#dbceff'];
export const ink = ['#273b41', '#137164', '#b24b22', '#6445a2'];
const key = (employee) =>
  'daftar.whiteboard.v1.' + employee.trim().toLowerCase();
const MAX_BYTES = 2000000;
const encodedSize = (raw) => new TextEncoder().encode(raw).length;
const valid = (n) => Number.isFinite(n) && Math.abs(n) < 1e9;
export const clamp = (k) => Math.min(4, Math.max(0.15, k));
export const blank = () => ({
  version: 1,
  items: [],
  view: { x: 0, y: 0, k: 1 },
});
export function parseBoard(raw) {
  const fail = () => {
    throw Error('Choose a valid Daftar board file under 2 MB.');
  };
  if (typeof raw !== 'string' || encodedSize(raw) > MAX_BYTES) fail();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    fail();
  }
  const { view, items, version } = data || {};
  if (
    version !== 1 ||
    !view ||
    ![view.x, view.y, view.k].every(valid) ||
    clamp(view.k) !== view.k ||
    !Array.isArray(items) ||
    items.length > 3000
  )
    fail();
  return {
    version,
    view: { x: view.x, y: view.y, k: view.k },
    items: items.map((item) => {
      const { kind, x, y, color, text, points } = item || {};
      if (![0, 1, 2, 3].includes(color)) fail();
      if (kind === 'note') {
        if (
          !valid(x) ||
          !valid(y) ||
          typeof text !== 'string' ||
          text.length > 32768
        )
          fail();
        return { kind, x, y, color, text };
      }
      if (
        !['pen', 'arrow', 'box'].includes(kind) ||
        !Array.isArray(points) ||
        points.length < 2 ||
        (kind !== 'pen' && points.length !== 2)
      )
        fail();
      if (
        !points.every(
          (p) => Array.isArray(p) && p.length === 2 && p.every(valid),
        )
      )
        fail();
      return { kind, points, color };
    }),
  };
}
export function readBoard(employee) {
  const raw = localStorage.getItem(key(employee));
  return raw === null ? blank() : parseBoard(raw);
}
export function writeBoard(employee, board) {
  const raw = JSON.stringify(board);
  if (encodedSize(raw) > MAX_BYTES || board.items.length > 3000)
    throw Error('Board full. Export a copy and clear some space.');
  localStorage.setItem(key(employee), raw);
}
export function boardText(employee) {
  try {
    return readBoard(employee)
      .items.filter((i) => i.kind === 'note')
      .map((i) => i.text.trim())
      .filter(Boolean)
      .join('\n\n');
  } catch {
    return '';
  }
}
export function newCard(board, text = '', color = 0) {
  const { x, y } = board.view;
  let dx = x - 112,
    dy = y - 78;
  // Stagger near the current camera so a new card always has an exposed handle.
  for (
    let i = 0;
    i < 8 &&
    board.items.some(
      (n) =>
        n.kind === 'note' && Math.abs(n.x - dx) < 20 && Math.abs(n.y - dy) < 20,
    );
    i++
  ) {
    dx += 24;
    dy += 24;
  }
  return { kind: 'note', text, x: dx, y: dy, color };
}
export function addBoardNote(employee, text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 32768)
    throw Error('Use 1–32,768 characters per board note.');
  const board = readBoard(employee);
  const card = newCard(
    board,
    text,
    board.items.filter((i) => i.kind === 'note').length % 4,
  );
  board.items.push(card);
  board.view = { x: card.x + 112, y: card.y + 78, k: 1 };
  writeBoard(employee, board);
  if (typeof window !== 'undefined')
    window.dispatchEvent(
      new CustomEvent('daftar:board', { detail: key(employee) }),
    );
  return card;
}
export function watchBoard(employee, fn) {
  const refresh = (e) => {
    if ((e.key ?? e.detail) === key(employee)) fn();
  };
  window.addEventListener('storage', refresh);
  window.addEventListener('daftar:board', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('daftar:board', refresh);
  };
}
export function zoomView(view, k, x, y) {
  k = clamp(k);
  return {
    x: view.x + x * (1 / view.k - 1 / k),
    y: view.y + y * (1 / view.k - 1 / k),
    k,
  };
}
export function fitBoard(items, width, height) {
  if (!items.length) return blank().view;
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const item of items) {
    const coords =
      item.kind === 'note'
        ? [
            [item.x, item.y],
            [item.x + 224, item.y + 156],
          ]
        : item.points;
    for (const [x, y] of coords) {
      l = Math.min(x, l);
      t = Math.min(y, t);
      r = Math.max(x, r);
      b = Math.max(y, b);
    }
  }
  return {
    x: (l + r) / 2,
    y: (t + b) / 2,
    k: clamp(
      Math.min(1, (width - 48) / (r - l || 1), (height - 80) / (b - t || 1)),
    ),
  };
}
