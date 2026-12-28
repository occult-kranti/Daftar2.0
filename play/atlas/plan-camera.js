import { clear, rooms, route } from './plan-geometry.js';

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const directions = {
  w: [0, -1],
  arrowup: [0, -1],
  s: [0, 1],
  arrowdown: [0, 1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};
const length = ([x, y]) => Math.hypot(x, y);
function delta([a, b], [x, y]) {
  return [a - x, b - y];
}

export function mountPlan(root, callbacks, apiRef, person) {
  const world = root.querySelector('.bp-world'),
    grid = root.querySelector('#bp-grid'),
    player = root.querySelector('.bp-player'),
    image = player.querySelector('image'),
    marker = root.querySelector('.bp-path');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = new AbortController();
  const listen = (el, ev, f, opts) =>
    el.addEventListener(ev, f, { ...opts, signal: controls.signal });
  let w = root.clientWidth,
    h = root.clientHeight,
    z = 1,
    tx = 0,
    ty = 0,
    reported,
    automatic = true;
  let walk = [600, 390],
    dir = 'S',
    frame = 0,
    points = [],
    raf,
    last = 0,
    travel = 0;
  const keys = new Set();
  let quiet;
  function paint() {
    if (!quiet) root.setAttribute('data-shifting', '');
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      quiet = 0;
      root.removeAttribute('data-shifting');
    }, 130);
    const transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    world.style.transform = transform;
    // Keep pattern coordinates small even after a long pan.
    const step = z < 0.5 ? z * 5 : z;
    grid.setAttribute(
      'patternTransform',
      `translate(${tx % (100 * step)} ${ty % (100 * step)}) scale(${step})`,
    );
    if (reported !== z) {
      reported = z;
      callbacks.current.onZoom?.(z);
    }
  }
  const local = ([x, y]) => [(x - tx) / z, (y - ty) / z];
  function center(x, y, scale = z, offset = 0) {
    z = clamp(scale, 0.12, 4);
    tx = w / 2 - x * z - offset;
    ty = h / 2 - y * z;
    paint();
  }
  const fit = () => Math.min(w / 1200, h / 780);
  function initial() {
    center(600, 390, w < 660 ? Math.min(0.96, w / 460) : fit());
  }
  let transition;
  function stopFocus() {
    cancelAnimationFrame(transition);
    transition = 0;
  }
  function reframe(x, y, scale, offset = 0) {
    stopFocus();
    automatic = false;
    if (reduce.matches) return center(x, y, scale, offset);
    const start = performance.now();
    const from = local([w / 2, h / 2]),
      before = z;
    const target = clamp(scale, 0.12, 4);
    function frame(now) {
      const t = clamp((now - start) / 180, 0, 1),
        progress = 1 - (1 - t) ** 3;
      center(
        from[0] + (x - from[0]) * progress,
        from[1] + (y - from[1]) * progress,
        before + (target - before) * progress,
        offset * progress,
      );
      if (t < 1) transition = requestAnimationFrame(frame);
    }
    transition = requestAnimationFrame(frame);
  }
  function zoom(factor, from = [w / 2, h / 2], to = from) {
    stopFocus();
    const [x, y] = local(from);
    automatic = false;
    z = clamp(z * factor, 0.12, 4);
    tx = to[0] - x * z;
    ty = to[1] - y * z;
    paint();
  }
  const observer = new ResizeObserver(() => {
    stopFocus();
    const [x, y] = local([w / 2, h / 2]);
    w = root.clientWidth;
    h = root.clientHeight;
    if (!w || !h) return;
    if (automatic) initial();
    else center(x, y);
  });
  observer.observe(root);
  initial();
  const api = {
    fit() {
      reframe(600, 390, fit());
    },
    home() {
      reframe(...walk, Math.max(0.9, fit()));
    },
    zoomBy(f) {
      if (Number.isFinite(f) && f > 0) zoom(f);
    },
    focus(id) {
      const room = rooms.find((r) => r.id === id);
      if (!room) return;
      reframe(room.x, room.y, Math.max(1.1, z), w > 810 ? 142 : 0);
    },
  };
  if (apiRef) apiRef.current = api;
  listen(root, 'focusin', (e) => {
    const room = rooms.find((r) => r.id === e.target.dataset.person);
    if (!room) return;
    const sx = room.x * z + tx,
      sy = room.y * z + ty;
    if (sx < 55 * z || sx > w - 55 * z || sy < 40 * z || sy > h - 60 * z)
      api.focus(room.id);
  });
  const pointers = new Map();
  let anchor,
    pressed,
    drag = false;
  function point(e) {
    const box = root.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }
  listen(
    root,
    'wheel',
    (e) => {
      if (e.target.closest('.bp-notes')) return;
      e.preventDefault();
      const step = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1;
      zoom(
        Math.exp(
          -clamp(e.deltaY * step, -300, 300) * (e.ctrlKey ? 0.007 : 0.0017),
        ),
        point(e),
      );
    },
    { passive: false },
  );
  listen(root, 'pointerdown', (e) => {
    if (e.button > 1 || e.target.closest('.bp-notes') || pointers.size >= 2)
      return;
    e.preventDefault();
    stopFocus();
    root.focus({ preventScroll: true });
    root.setPointerCapture(e.pointerId);
    anchor = point(e);
    pointers.set(e.pointerId, anchor);
    pressed = e.target.closest('[data-person]')?.dataset.person;
    drag = pointers.size > 1 || e.button === 1;
  });
  listen(root, 'pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = point(e),
      prev = pointers.get(e.pointerId);
    if (!drag && length(delta(p, anchor)) < 5) return;
    drag = true;
    root.setAttribute('data-dragging', '');
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== prev);
      const mid = (a) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2];
      zoom(
        Math.max(1, length(delta(other, p))) /
          Math.max(1, length(delta(other, prev))),
        mid(prev),
        mid(p),
      );
    } else zoom(1, prev, p);
    pointers.set(e.pointerId, p);
  });
  const stop = (e) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    root.removeAttribute('data-dragging');
    if (e.type !== 'pointerup' || drag) return;
    const [x, y] = local(point(e));
    const { tool, onBlank, onSelect } = callbacks.current;
    if (tool === 'pan') return;
    if (tool === 'note') return onBlank?.({ x, y });
    if (pressed) return onSelect?.(pressed);
    if (clear(x, y)) {
      points = route(walk, [x, y]);
      tick();
    }
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(root, type, stop);
  function tick() {
    if (!raf) raf = requestAnimationFrame(move);
  }
  function move(now) {
    raf = 0;
    let budget = last ? Math.min(8, (now - last) * 0.19) : 3;
    last = now;
    let dx = 0,
      dy = 0;
    for (const key of keys) {
      dx += directions[key][0];
      dy += directions[key][1];
    }

    const before = walk;
    while (budget > 0) {
      if (!keys.size && points.length) [dx, dy] = delta(points[0], walk);
      else if (!keys.size) break;
      const dist = Math.hypot(dx, dy);
      if (!dist) {
        if (keys.size) break;
        points.shift();
        continue;
      }
      const n = Math.min(budget, keys.size ? 2 : dist);
      let [x, y] = walk;
      if (keys.size) {
        if (clear(x + (dx * n) / dist, y)) x += (dx * n) / dist;
        if (clear(x, y + (dy * n) / dist)) y += (dy * n) / dist;
      } else {
        x += (dx * n) / dist;
        y += (dy * n) / dist;
        if (dist <= n) points.shift();
      }
      walk = [x, y];
      budget -= n;
    }
    [dx, dy] = delta(walk, before);
    if (dx || dy) {
      dir =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';
      travel += Math.hypot(dx, dy);
      player.setAttribute('transform', `translate(${walk.join(' ')})`);
      const sx = walk[0] * z + tx,
        sy = walk[1] * z + ty,
        m = Math.min(w / 4, h / 4, 70);
      if (sx < m || sy < m || sx > w - m || sy > h - m) {
        tx += clamp(sx, m, w - m) - sx;
        ty += clamp(sy, m, h - m) - sy;
        paint();
      }
    }
    const moving = keys.size || points.length;
    frame = Math.floor(travel / 11) % 8;
    const src = person(
      5,
      moving && !reduce.matches ? 'walk' : 'idle',
      dir,
      moving && !reduce.matches ? frame : 0,
    );
    if (image.getAttribute('href') !== src) image.setAttribute('href', src);
    marker.setAttribute(
      'points',
      points.length ? [walk, ...points].join(' ') : '',
    );
    if (moving) tick();
    else last = 0;
  }
  listen(window, 'keydown', (e) => {
    const k = e.key.toLowerCase();
    if (
      !Object.hasOwn(directions, k) ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.defaultPrevented ||
      (!root.contains(e.target) &&
        e.target !== document.body &&
        !e.target.closest('.at-actions'))
    )
      return;
    if (!root.getClientRects().length || e.target.closest('.bp-notes')) return;
    e.preventDefault();
    points = [];
    stopFocus();
    keys.add(k);
    tick();
  });
  listen(window, 'keyup', (e) => keys.delete(e.key.toLowerCase()));
  listen(window, 'blur', () => keys.clear());
  listen(root, 'focusout', () => keys.clear());
  return () => {
    stopFocus();
    clearTimeout(quiet);
    controls.abort();
    observer.disconnect();
    cancelAnimationFrame(raf);
    if (apiRef?.current === api) apiRef.current = null;
  };
}
