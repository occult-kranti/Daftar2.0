// Camera translation is in viewport pixels. Cards always keep their world coordinates.
export function mountCanvas(root, world, callbacks, apiRef) {
  const controller = new AbortController();
  const listen = (type, handler, options) =>
    root.addEventListener(type, handler, {
      ...options,
      signal: controller.signal,
    });
  const pointers = new Map();
  const originalTouchAction = root.style.touchAction;
  root.style.touchAction = 'none';
  let width = root.clientWidth,
    height = root.clientHeight;
  let x = width / 2,
    y = height / 2,
    scale = 1,
    reported;
  let drag,
    moved = false;

  function paint() {
    world.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
    let grid = 24 * scale;
    while (grid < 12) grid *= 4;
    root.style.setProperty('--grid-size', grid + 'px');
    root.style.setProperty('--grid-x', (x % grid) + 'px');
    root.style.setProperty('--grid-y', (y % grid) + 'px');
    if (reported !== scale) {
      reported = scale;
      callbacks.current.onZoom?.(scale);
    }
  }
  const local = (p) => ({ x: (p.x - x) / scale, y: (p.y - y) / scale });
  const middle = () => ({ x: width / 2, y: height / 2 });
  function frame(point, zoom, anchor = middle()) {
    scale = Math.max(0.05, Math.min(4, zoom));
    x = anchor.x - point.x * scale;
    y = anchor.y - point.y * scale;
    paint();
  }
  const api = {
    point: () => local(middle()),
    getZoom: () => scale,
    pan(dx, dy) {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      x -= dx;
      y -= dy;
      paint();
    },
    center: (a, b) => frame({ x: a, y: b }, scale),
    resetZoom: () => frame(api.point(), 1),
    zoomBy(factor) {
      if (Number.isFinite(factor) && factor > 0)
        frame(api.point(), scale * factor);
    },
    fit() {
      let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity;
      for (const card of world.querySelectorAll('[data-card]')) {
        if (!card.offsetWidth || !card.offsetHeight) continue;
        left = Math.min(left, card.offsetLeft);
        top = Math.min(top, card.offsetTop);
        right = Math.max(right, card.offsetLeft + card.offsetWidth);
        bottom = Math.max(bottom, card.offsetTop + card.offsetHeight);
      }
      if (left === Infinity) return frame({ x: 0, y: 0 }, 1);
      const pad = Math.min(72, width * 0.1, height * 0.1);
      frame(
        { x: (left + right) / 2, y: (top + bottom) / 2 },
        Math.min(
          1,
          (width - 2 * pad) / (right - left),
          (height - 2 * pad) / (bottom - top),
        ),
      );
    },
  };
  const resize = new ResizeObserver(() => {
    const point = api.point();
    width = root.clientWidth;
    height = root.clientHeight;
    frame(point, scale);
  });
  apiRef.current = api;
  resize.observe(root);
  paint();

  function screen(event) {
    const bounds = root.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function ignored(event) {
    const el =
      event.target.nodeType === 1 ? event.target : event.target.parentElement;
    if (el.closest('[data-no-drag], a, [role="link"]')) return true;
    const control = el.closest(
      'input,textarea,select,button,summary,[role="button"],[contenteditable]:not([contenteditable="false"])',
    );
    return control && control !== el.closest('[data-card]');
  }

  listen(
    'wheel',
    (event) => {
      if (ignored(event)) return;
      event.preventDefault();
      if (pointers.size) return;
      callbacks.current.onNavigate?.();
      if (
        (event.deltaX || event.shiftKey) &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        x -= event.deltaX || event.deltaY;
        if (!event.shiftKey) y -= event.deltaY;
        paint();
      } else {
        const cursor = screen(event);
        const unit =
          event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
        frame(
          local(cursor),
          scale *
            Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.008 : 0.0017)),
          cursor,
        );
      }
    },
    { passive: false },
  );

  // Cards can be buttons. Capture on the card so a stationary tap still clicks it.
  function restore() {
    if (drag) {
      drag.card.style.left = drag.left;
      drag.card.style.top = drag.top;
      drag = null;
    }
  }
  listen('pointerdown', (event) => {
    if (event.button !== 0 || ignored(event) || pointers.size >= 2) return;
    const point = screen(event);
    const card = event.target.closest('[data-card]');
    if (pointers.size) {
      callbacks.current.onNavigate?.();
      restore();
      moved = true;
    } else {
      moved = false;
      if (card)
        drag = {
          card,
          left: card.style.left,
          top: card.style.top,
          x: card.offsetLeft,
          y: card.offsetTop,
          start: point,
        };
    }
    pointers.set(event.pointerId, point);
    (card || root).setPointerCapture(event.pointerId);
  });

  listen('pointermove', (event) => {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const p = screen(event);
    if (!moved && distance(prev, p) < 5) return;
    if (!moved) callbacks.current.onNavigate?.();
    moved = true;
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((q) => q !== prev);
      const factor =
        Math.max(1, distance(p, other)) / Math.max(1, distance(prev, other));
      frame(local(midpoint(prev, other)), scale * factor, midpoint(p, other));
    } else if (drag) {
      drag.to = {
        x: drag.x + (p.x - drag.start.x) / scale,
        y: drag.y + (p.y - drag.start.y) / scale,
      };
      drag.card.style.left = drag.to.x + 'px';
      drag.card.style.top = drag.to.y + 'px';
    } else {
      x += p.x - prev.x;
      y += p.y - prev.y;
      paint();
    }
    pointers.set(event.pointerId, p);
  });
  function end(event) {
    if (!pointers.delete(event.pointerId) || pointers.size) return;
    if (event.type !== 'pointerup') return restore();
    const finished = drag;
    drag = null;
    if (finished?.to)
      callbacks.current.onMove(finished.card.dataset.card, finished.to);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(type, end);
  listen('dragstart', (event) => {
    if (!ignored(event)) event.preventDefault();
  });
  listen('selectstart', (event) => {
    if (pointers.size && !ignored(event)) event.preventDefault();
  });
  listen(
    'click',
    (event) => {
      if (moved && event.detail && !ignored(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { capture: true },
  );
  listen('dblclick', (event) => {
    if (!moved && !ignored(event) && !event.target.closest('[data-card]'))
      callbacks.current.onBlank(local(screen(event)));
  });
  return () => {
    controller.abort();
    resize.disconnect();
    restore();
    root.style.touchAction = originalTouchAction;
    if (apiRef.current === api) apiRef.current = null;
  };
}
