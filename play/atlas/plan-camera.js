import { clear, rooms, route } from './plan-geometry.js';

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const scale = (z) => clamp(z, 0.12, 4);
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
const distance = ([a, b], [x, y]) => Math.hypot(a - x, b - y);
const lerp = (a, b, t) => a + (b - a) * t;
const speed = 215; // Drawing units per second.
const acceleration = 1200;

export function mountPlan(root, callbacks, apiRef) {
  const world = root.querySelector('.bp-world'),
    grid = root.querySelector('#bp-grid'),
    player = root.querySelector('.bp-player'),
    direction = player.querySelector('.bp-direction'),
    trail = root.querySelector('.bp-path'),
    target = root.querySelector('.bp-target');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = new AbortController();
  const listen = (el, ev, f, opts) =>
    el.addEventListener(ev, f, { ...opts, signal: controls.signal });
  const keys = new Set();
  const pointers = new Map();
  let w = root.clientWidth,
    h = root.clientHeight;
  let z = 1,
    tx = 0,
    ty = 0,
    reported,
    automatic = true;
  let walk = [600, 390],
    points = [],
    pace = 0,
    following = false;
  let anchor,
    pressed,
    drag = false,
    pivot,
    velocity;
  let motion,
    raf = 0,
    last = 0,
    quiet;

  const midpoint = () => [w / 2, h / 2];
  const local = ([x, y]) => [(x - tx) / z, (y - ty) / z];
  const fit = () => Math.min(w / 1200, h / 780);
  const centered = (x, y, zoom, [cx, cy] = midpoint()) => {
    const k = scale(zoom);
    return [cx - x * k, cy - y * k, k];
  };
  const point = (e) => {
    const box = root.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };

  trail.setAttribute('vector-effect', 'non-scaling-stroke');
  trail.setAttribute('stroke-linecap', 'round');
  trail.setAttribute('stroke-linejoin', 'round');
  trail.setAttribute('stroke-dasharray', '4 7');
  player.setAttribute('data-moving', 'false');

  function paint([x, y, k]) {
    if (!quiet) root.setAttribute('data-shifting', '');
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      quiet = 0;
      root.removeAttribute('data-shifting');
    }, 110);
    tx = x;
    ty = y;
    z = k;
    world.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    // Keep pattern coordinates small even after a long pan.
    const step = z < 0.5 ? z * 5 : z;
    // The drafting grid moves with its measurements. The interior's subtle
    // dotted paper is a fixed backdrop, so zoom does not rasterize it again.
    if (root.classList.contains('is-blueprint'))
      grid.setAttribute(
        'patternTransform',
        `translate(${tx % (100 * step)} ${ty % (100 * step)}) scale(${step})`,
      );
    if (w < 660) {
      const centerX = (w / 2 - tx) / z;
      const showArrows =
        z > w / 990 && ty + 390 * z > 28 && ty + 390 * z < h - 28;
      root.dataset.wings = !showArrows
        ? 'none'
        : centerX < 300
          ? 'east'
          : centerX > 900
            ? 'west'
            : 'both';
      root.style.setProperty('--hall', ty + 390 * z + 'px');
    }
    if (reported !== z) {
      root.dataset.lod =
        z < 0.43 ? 'overview' : z < 0.72 ? 'compact' : 'normal';
      reported = z;
      target?.setAttribute('r', 7 / z);
      callbacks.current.onZoom?.(z);
    }
  }
  function initial() {
    paint(
      centered(
        600,
        390,
        w < 660 ? Math.min(0.96, w / 460, Math.max(0.55, h / 660)) : fit(),
      ),
    );
  }

  // Camera and walking share a single frame clock. A new gesture takes
  // ownership of the displayed position, never the previous destination.
  function tick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = last ? clamp(now - last, 0, 50) / 1000 : 1 / 60;
    last = now;
    if (motion) {
      const { start, duration, from, to, kind } = motion;
      const t = clamp((now - start) / duration, 0, 1);
      // Ease from rest for navigation, with immediate response for zoom/fling.
      const gain = kind === 'focus' ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      paint(t === 1 ? to : from.map((v, i) => lerp(v, to[i], gain)));
      if (t === 1) motion = null;
    }
    if (keys.size || points.length) advance(dt);
    if (motion || keys.size || points.length) tick();
    else last = 0;
  }
  function interrupt() {
    motion = null;
    automatic = false;
    following = false;
  }
  function tween(to, kind, duration) {
    interrupt();
    if (reduce.matches) return paint(to);
    motion = {
      start: performance.now(),
      from: [tx, ty, z],
      to,
      kind,
      duration,
    };
    tick();
  }

  // Interpolate screen translation and scale with exactly the same gain.
  // This keeps the chosen world point under the cursor for the entire zoom.
  function zoomTo(k, at = pivot || midpoint(), duration = 175) {
    if (!Number.isFinite(k) || k <= 0) return;
    tween(centered(...local(at), k, at), 'zoom', duration);
  }
  function zoomBy(factor, at, duration) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const pending = motion?.kind === 'zoom' ? motion.to[2] : z;
    // Accumulate wheel detents, but reverse immediately when the user reverses.
    const base = (pending - z) * (factor - 1) > 0 ? pending : z;
    // The toolbar's 100% action passes the reciprocal of its displayed zoom.
    zoomTo(Math.abs(factor * z - 1) < 1e-10 ? 1 : base * factor, at, duration);
  }
  function navigate(to) {
    pivot = null;
    tween(to, 'focus', 230);
  }
  const api = {
    fit() {
      navigate(centered(600, 390, fit()));
    },
    home() {
      navigate(centered(...walk, Math.max(0.9, fit())));
    },
    zoomBy,
    zoomTo,
    wing(dir) {
      const x = local(midpoint())[0];
      const target = dir < 0 ? (x > 900 ? 600 : 220) : x < 300 ? 600 : 980;
      navigate(
        centered(
          target,
          390,
          Math.min(1, w / (target === 600 ? 460 : 364), h / 660),
        ),
      );
    },
    syncGrid() {
      paint([tx, ty, z]);
    },
    focus(id) {
      const room = rooms.find((r) => r.id === id);
      if (!room) return;
      // Leave room for the side inspector or the bottom sheet on phones.
      const side = w >= 620;
      const center = side
        ? [w / 2 - 150, h / 2]
        : [w / 2, Math.max(62, h * 0.23)];
      const cap = Math.max(
        1.1,
        Math.min(side ? w - 300 : w, side ? h : h * 0.43) / 150,
      );
      navigate(centered(room.x, room.y, clamp(z, 1.1, cap), center));
    },
  };
  if (apiRef) apiRef.current = api;
  const observer = new ResizeObserver(() => {
    const width = root.clientWidth,
      height = root.clientHeight;
    if (!width || !height || (width === w && height === h)) return;
    const before = local(midpoint());
    w = width;
    h = height;
    motion = pivot = null;
    if (automatic) initial();
    else paint(centered(...before, z));
  });
  observer.observe(root);
  initial();

  listen(root, 'focusin', (e) => {
    const room = rooms.find((r) => r.id === e.target.dataset.person);
    if (!room) return;
    const sx = room.x * z + tx,
      sy = room.y * z + ty;
    if (sx < 55 * z || sx > w - 55 * z || sy < 40 * z || sy > h - 60 * z)
      navigate(centered(room.x, room.y, Math.max(1, z)));
  });
  listen(
    root,
    'wheel',
    (e) => {
      if (e.target.closest('.bp-notes') || pointers.size || !e.deltaY) return;
      e.preventDefault();
      const step = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1;
      const delta = clamp(e.deltaY * step, -300, 300);
      pivot = point(e);
      zoomBy(Math.exp(-delta * (e.ctrlKey ? 0.007 : 0.0017)), pivot, 135);
    },
    { passive: false },
  );
  listen(root, 'pointerdown', (e) => {
    if (
      e.button > 1 ||
      e.target.closest('.bp-notes,.bp-wing') ||
      pointers.size >= 2
    )
      return;
    e.preventDefault();
    interrupt();
    root.focus({ preventScroll: true });
    root.setPointerCapture(e.pointerId);
    anchor = point(e);
    pointers.set(e.pointerId, anchor);
    pressed = e.target.closest('[data-person]')?.dataset.person;
    drag = pointers.size > 1 || e.button === 1;
    velocity = null;
  });
  listen(root, 'pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = point(e);
    if (!drag && distance(p, anchor) < (e.pointerType === 'touch' ? 8 : 5))
      return;
    drag = true;
    interrupt();
    root.setAttribute('data-dragging', '');
    if (pointers.size === 2) {
      velocity = null;
      const other = [...pointers.values()].find((v) => v !== prev);
      const mid = (a) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2];
      const factor =
        Math.max(1, distance(other, p)) / Math.max(1, distance(other, prev));
      pivot = mid(p);
      paint(centered(...local(mid(prev)), z * factor, pivot));
    } else {
      const dx = p[0] - prev[0],
        dy = p[1] - prev[1];
      const elapsed = velocity && e.timeStamp - velocity.time;
      if (elapsed > 0 && elapsed < 70) {
        const gain = 1 - Math.exp(-elapsed / 23);
        velocity.x = lerp(velocity.x, dx / elapsed, gain);
        velocity.y = lerp(velocity.y, dy / elapsed, gain);
      } else velocity = { x: 0, y: 0 };
      velocity.time = e.timeStamp;
      pivot = p;
      paint([tx + dx, ty + dy, z]);
    }
    pointers.set(e.pointerId, p);
  });
  function stop(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      velocity = null;
      return;
    }
    root.removeAttribute('data-dragging');
    if (e.type !== 'pointerup') return;
    if (drag) {
      if (reduce.matches || !velocity || e.timeStamp - velocity.time > 55)
        return;
      const { x, y } = velocity,
        v = Math.hypot(x, y);
      if (v > 0.12) {
        const coast = Math.min(65, (Math.min(w, h) * 0.27) / v);
        tween([tx + x * coast, ty + y * coast, z], 'coast', 195);
      }
      return;
    }
    pivot = point(e);
    const [x, y] = local(pivot);
    const { tool, onBlank, onSelect } = callbacks.current;
    if (tool === 'pan') return;
    if (tool === 'note') return onBlank?.({ x, y });
    if (pressed) return onSelect?.(pressed);
    if (clear(x, y)) {
      keys.clear();
      player.setAttribute('data-moving', 'false');
      points = route(walk, [x, y]);
      following = true;
      pace = 0;
      showRoute();
      if (reduce.matches) finishRoute();
      else if (points.length) tick();
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(root, type, stop);

  function showRoute() {
    trail.setAttribute(
      'points',
      points.length ? [walk, ...points].join(' ') : '',
    );
    if (!target) return;
    if (points.length) {
      const [x, y] = points.at(-1);
      target.setAttribute('cx', x);
      target.setAttribute('cy', y);
    }
    target.setAttribute('visibility', points.length ? 'visible' : 'hidden');
  }
  function position(before) {
    const [x, y] = walk,
      dx = x - before[0],
      dy = y - before[1];
    const moved = !!(dx || dy);
    player.setAttribute(
      'data-moving',
      String(moved && !reduce.matches && !!(keys.size || points.length)),
    );
    if (!moved) return;
    player.setAttribute('transform', `translate(${x} ${y})`);
    direction?.setAttribute(
      'transform',
      `rotate(${(Math.atan2(dx, -dy) * 180) / Math.PI})`,
    );
    if (following && !motion && !pointers.size) {
      const sx = x * z + tx,
        sy = y * z + ty;
      const margin = Math.min(w / 4, h / 4, Math.max(64, 42 * z));
      const panX = clamp(sx, margin, w - margin) - sx;
      const panY = clamp(sy, margin, h - margin) - sy;
      if (panX || panY) paint([tx + panX, ty + panY, z]);
    }
  }
  function finishRoute() {
    if (!points.length) return;
    const before = points.at(-2) || walk;
    walk = points.at(-1);
    points = [];
    pace = 0;
    position(before);
    showRoute();
  }
  function advance(dt) {
    const before = walk;
    let dx = 0,
      dy = 0;
    for (const key of keys) {
      dx += directions[key][0];
      dy += directions[key][1];
    }
    // Brake over the last few drawing units, without rounding corners or
    // cutting through furniture. Each route segment was cleared by geometry.
    const remaining =
      points.length === 1 ? distance(walk, points[0]) : Infinity;
    pace = reduce.matches
      ? speed
      : Math.min(
          speed,
          pace + acceleration * dt,
          Math.max(35, Math.sqrt(2 * acceleration * remaining)),
        );
    let budget = pace * dt;
    while (budget > 0) {
      if (points.length) {
        const next = points[0],
          d = distance(walk, next);
        if (d <= budget) {
          walk = points.shift();
          budget -= d;
          continue;
        }
        walk = [
          lerp(walk[0], next[0], budget / d),
          lerp(walk[1], next[1], budget / d),
        ];
        break;
      }
      if (!keys.size || !(dx || dy)) break;
      const n = Math.min(budget, 2),
        k = n / Math.hypot(dx, dy);
      let [x, y] = walk;
      if (clear(x + dx * k, y)) x += dx * k;
      if (clear(x, y + dy * k)) y += dy * k;
      walk = [x, y];
      budget -= n;
    }
    position(before);
    if (!keys.size) showRoute();
    if (!keys.size && !points.length) pace = 0;
  }
  function stopKeys() {
    keys.clear();
    if (!points.length) {
      pace = 0;
      player.setAttribute('data-moving', 'false');
    }
  }
  listen(window, 'keydown', (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.defaultPrevented ||
      e.isComposing ||
      (!root.contains(e.target) &&
        e.target !== document.body &&
        !e.target.closest?.('.at-actions,.at-layer')) ||
      e.target.closest?.(
        '.bp-notes,textarea,input,select,[contenteditable],dialog',
      ) ||
      !root.getClientRects().length
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'Escape') {
      motion = null;
      points = [];
      stopKeys();
      showRoute();
      return;
    }
    if (['+', '=', '-', '0', 'home'].includes(k)) {
      e.preventDefault();
      if (k === 'home') api.home();
      else if (k === '0') zoomTo(1, midpoint());
      else zoomBy(k === '-' ? 1 / 1.22 : 1.22, midpoint());
      return;
    }
    if (!Object.hasOwn(directions, k) || pointers.size) return;
    e.preventDefault();
    if (keys.has(k)) return;
    interrupt();
    following = true;
    points = [];
    showRoute();
    const start = !keys.size;
    if (start) pace = 65;
    keys.add(k);
    // A tap can begin and end before the next paint. Give it a small step.
    if (start) advance(1 / 60);
    tick();
  });
  listen(window, 'keyup', (e) => {
    if (keys.delete(e.key.toLowerCase()) && !keys.size) stopKeys();
  });
  listen(window, 'blur', stopKeys);
  listen(root, 'focusout', stopKeys);
  listen(reduce, 'change', () => {
    if (!reduce.matches) return;
    if (motion) paint(motion.to);
    motion = null;
    finishRoute();
  });
  return () => {
    clearTimeout(quiet);
    controls.abort();
    observer.disconnect();
    cancelAnimationFrame(raf);
    for (const id of pointers.keys())
      if (root.hasPointerCapture(id)) root.releasePointerCapture(id);
    root.removeAttribute('data-dragging');
    root.removeAttribute('data-shifting');
    points = [];
    showRoute();
    stopKeys();
    if (apiRef?.current === api) apiRef.current = null;
  };
}
