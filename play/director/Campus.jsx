import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  MapPin,
  X,
  Footprints,
  ArrowRight,
} from 'lucide-react';
import { drawPerson, TRIM } from '../art/index.js';
import { atlasLot } from './AtlasCampus.js';
import './campus.css';

// Two world units per painted pixel. All buildings open onto one unbroken esplanade.
const LOT = 448,
  HEIGHT = 648,
  EDGE = 370,
  WATER = 516;
const ink = '#233b43',
  paper = '#fff3ce',
  shade = '#213a453b',
  brown = '#714737',
  gold = '#ffcb5a';
const accents = [
  '#d78242',
  '#408772',
  '#806bb3',
  '#4284a9',
  '#ae5c43',
  '#268987',
];
const face = (i) => [0, 1, 2, 3, 4, 6][i % 6];
const clip = (x, min, max) => Math.min(max, Math.max(min, x));
const center = (i) => i * LOT + LOT / 2;
const nearest = (x, n) => clip(Math.floor(x / LOT), 0, n - 1);

function tree(r, x, y, s = 1) {
  const box = (a, b, w, h, c) => r(x + a * s, y + b * s, w * s, h * s, c);
  box(-12, -2, 30, 6, shade);
  box(-9, 3, 22, 3, shade);
  box(-3, -16, 6, 17, brown);
  box(-2, -12, 2, 11, '#ca8e50');
  for (const [u, v, w, h, c] of [
    [-16, -30, 32, 18, '#23594a'],
    [-12, -34, 24, 25, '#23594a'],
    [-19, -27, 37, 11, '#23594a'],
    [-17, -29, 32, 11, '#398256'],
    [-14, -35, 25, 15, '#398256'],
    [-10, -39, 18, 22, '#398256'],
    [-11, -36, 18, 13, '#76ab53'],
    [-7, -40, 10, 7, '#76ab53'],
    [-15, -31, 10, 9, '#76ab53'],
    [-9, -37, 7, 3, '#bbd767'],
    [-13, -32, 5, 4, '#bbd767'],
    [-14, -23, 4, 2, '#9cc563'],
    [3, -28, 6, 4, '#9cc563'],
    [9, -25, 3, 3, '#76ab53'],
    [-5, -18, 7, 3, '#398256'],
  ])
    box(u, v, w, h, c);
}

function planter(r, x, y) {
  r(x + 2, y + 3, 31, 10, shade);
  r(x, y, 31, 11, brown);
  r(x + 1, y + 2, 29, 6, '#bd7043');
  r(x, y, 31, 2, '#f4b86a');
  for (let j = 0; j < 5; j++) {
    const u = x + 1 + j * 6,
      v = y - 4 - (j % 2) * 3;
    r(u, v, 5, 6 + (j % 2) * 3, '#2d7049');
    r(u, v, 4, 3, '#82ac56');
    r(u + 1, v - 2, 3, 3, j % 2 ? paper : gold);
    r(u + 2, v - 1, 1, 1, '#eb8551');
  }
}
function lamp(r, x, y) {
  r(x - 3, y, 12, 3, shade);
  r(x - 3, y - 4, 7, 6, ink);
  r(x - 1, y - 31, 3, 29, ink);
  r(x, y - 28, 1, 22, '#717c6e');
  r(x - 4, y - 39, 9, 12, ink);
  r(x - 3, y - 37, 7, 8, gold);
  r(x - 2, y - 36, 4, 6, paper);
  r(x - 5, y - 39, 11, 2, ink);
  r(x - 2, y - 42, 5, 3, ink);
  r(x, y - 43, 1, 2, gold);
}
function bench(r, x, y) {
  r(x + 2, y - 5, 44, 12, shade);
  for (const u of [x + 3, x + 35]) r(u, y - 15, 4, 18, ink);
  for (const h of [-18, -13, -6, -2]) {
    r(x, y + h, 42, 4, brown);
    r(x + 1, y + h, 40, 2, '#db9250');
    r(x + 2, y + h, 2, 1, paper);
    r(x + 38, y + h, 2, 1, paper);
  }
}

function building(r, i) {
  const trim = accents[i % 6],
    stone = ['#f5d698', '#cedfb6', '#f3d7ce', '#c3dce3', '#efbf96', '#e9dbad'][
      i % 6
    ];
  const slate = [
    '#65453f',
    '#305a51',
    '#504768',
    '#354e66',
    '#744343',
    '#254d52',
  ][i % 6];
  // Recessed entrance and sunlit masonry.
  r(39, 93, 155, 92, shade);
  r(33, 87, 158, 90, ink);
  r(35, 90, 154, 85, stone);
  for (let y = 121; y < 172; y += 6) {
    r(35, y, 154, 1, '#7b59311f');
    for (let x = 39 + (y % 12) * 2; x < 189; x += 16)
      r(x, y + 1, 1, 5, '#7b59311f');
  }
  r(35, 169, 154, 6, brown);
  r(36, 169, 152, 2, '#d09464');
  // Sloped roof, dormer and cast metal seam caps.
  r(31, 74, 162, 50, ink);
  r(27, 102, 170, 17, ink);
  r(29, 105, 166, 11, slate);
  for (let y = 0; y < 8; y++) {
    const a = 39 - y;
    r(a - 2, 59 + y * 6, 228 - 2 * a, 7, ink);
    r(a, 60 + y * 6, 224 - 2 * a, 6, slate);
    r(a, 60 + y * 6, 224 - 2 * a, 1, '#ffffff38');
    for (let x = a + 3 + (y % 2) * 5; x < 219 - a; x += 11)
      r(x, 61 + y * 6, 1, 5, shade);
  }
  r(29, 109, 166, 2, trim);
  r(29, 112, 166, 1, paper);
  r(34, 118, 156, 6, shade);
  for (const x of [40, 83, 135, 178]) {
    r(x, 121, 7, 49, '#986950');
    r(x, 121, 5, 48, paper);
    r(x - 1, 120, 9, 5, trim);
    r(x - 1, 165, 9, 5, brown);
    r(x - 1, 165, 9, 2, paper);
  }
  // Reflections in the windows, blinds and striped awnings.
  for (const x of [50, 145]) {
    r(x, 128, 29, 33, brown);
    r(x + 1, 129, 27, 31, paper);
    for (const u of [x + 2, x + 15]) {
      r(u, 130, 12, 29, '#3b686f');
      r(u + 1, 134, 10, 21, '#679da5');
      for (let j = 0; j < 5; j++) r(u + 6 - j, 139 + j * 2, 4, 2, '#9bced0');
      r(u + 1, 152, 4, 4, '#326069');
    }
    r(x, 144, 29, 2, paper);
    r(x - 2, 159, 33, 3, ink);
    r(x - 1, 159, 31, 2, paper);
    r(x - 2, 125, 33, 10, ink);
    for (let a = 0; a < 8; a++) {
      r(x - 2 + 4 * a, 124, 4, 9, a % 2 ? paper : trim);
      r(x - 2 + 4 * a, 131, 4, 3, shade);
    }
  }
  r(93, 120, 38, 55, brown);
  r(95, 121, 34, 53, paper);
  r(97, 124, 30, 50, ink);
  for (const x of [99, 113]) {
    r(x, 127, 12, 45, '#965334');
    r(x + 1, 129, 10, 24, '#42656a');
    r(x + 2, 131, 8, 14, '#77a7ac');
    r(x + 1, 138, 10, 1, ink);
    r(x + 2, 157, 8, 12, '#bc7648');
  }
  r(107, 151, 3, 5, gold);
  r(114, 151, 3, 5, gold);
  r(90, 173, 44, 4, ink);
  r(90, 173, 44, 2, paper);
  r(87, 177, 50, 5, '#816451');
  r(87, 177, 50, 3, '#ecd2a8');
  // Roof silhouettes vary without moving the doorway.
  if (i % 3 === 0) {
    r(149, 49, 17, 29, ink);
    r(151, 51, 13, 25, '#b4694a');
    r(147, 48, 21, 6, brown);
    r(148, 48, 19, 2, paper);
    for (let y = 57; y < 76; y += 5) r(151, y, 13, 1, '#da9368');
  } else if (i % 3 === 1) {
    for (const x of [47, 139]) {
      r(x, 71, 36, 24, ink);
      for (let k = 0; k < 3; k++)
        for (let j = 0; j < 2; j++) {
          r(x + 2 + k * 11, 73 + j * 10, 10, 9, '#5884a1');
          r(x + 2 + k * 11, 73 + j * 10, 10, 2, '#98c2cb');
        }
    }
  } else {
    r(55, 45, 2, 35, ink);
    r(57, 45, 19, 11, trim);
    r(65, 47, 13, 11, trim);
    r(58, 46, 4, 8, paper);
  }
  r(87, 90, 50, 27, ink);
  r(89, 92, 46, 23, trim);
  r(91, 94, 42, 19, slate);
  // Brass keystone with a six-pixel clock face.
  for (const [w, h] of [
    [11, 6],
    [9, 9],
    [6, 11],
  ])
    r(112 - w, 103 - h, 2 * w, 2 * h, paper);
  r(111, 95, 2, 10, ink);
  r(112, 103, 6, 2, ink);
  r(110, 102, 4, 4, trim);
  planter(r, 50, 168);
  planter(r, 143, 168);
}
function lot(i, occupied) {
  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 324;
  const ctx = canvas.getContext('2d');
  const r = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  r(0, 0, 224, 324, '#91b968');
  for (let j = 0; j < 230; j++) {
    const x = (j * 37) % 223,
      y = (j * 23 + Math.floor(j / 7) * 31) % 280;
    r(x, y, 3, 1, j % 2 ? '#acd173' : '#76a65d');
  }
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 5; x++)
      tree(r, 20 + x * 46 + (y % 2) * 12, 20 + y * 28 + (x % 2) * 5);
  r(0, 81, 224, 7, '#577752');
  r(0, 82, 224, 2, '#c9d57a');
  for (let x = 0; x < 224; x += 16) r(x, 80, 2, 11, '#617849');
  if (occupied) building(r, i);
  else {
    // Public garden beyond the last office.
    for (const x of [42, 110, 181]) tree(r, x, 156, 2);
    for (const x of [32, 146]) bench(r, x, 176);
    planter(r, 94, 170);
  }
  for (const x of [19, 206]) {
    tree(r, x, 117);
    tree(r, x, 151);
    lamp(r, x, 179);
  }
  r(0, 182, 224, 77, '#b98c63');
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 14; x++) {
      const u = x * 16,
        v = 184 + y * 8;
      r(u, v, 16, 8, '#d2af80');
      r(u, v, 15, 7, (x + y) % 3 ? '#f2d5a5' : '#ebc998');
      r(u, v, 15, 1, '#ffe4b7');
    }
  for (const y of [183, 252]) {
    r(0, y, 224, 3, '#bd7e58');
    for (let x = 0; x < 224; x += 8) r(x, y, 6, 2, '#ca8f58');
  }
  for (const x of [26, 69, 151, 194]) {
    r(x, 219, 5, 1, '#d6ad79');
    r(x + 2, 217, 1, 5, '#d6ad79');
  }
  bench(r, 46, 275);
  bench(r, 137, 275);
  for (const x of [14, 208]) tree(r, x, 286);
  r(0, 282, 224, 42, '#4b9caa');
  r(0, 282, 224, 8, '#377b89');
  for (let x = 0; x < 224; x += 16) {
    r(x, 276, 16, 9, brown);
    r(x, 277, 15, 6, '#ac7755');
    r(x, 276, 15, 3, '#ffe0a6');
    r(x, 277, 15, 1, paper);
  }
  for (let x = 0; x < 224; x += 32) {
    r(x, 266, 32, 2, ink);
    r(x, 271, 32, 1, ink);
    r(x, 262, 4, 15, ink);
    r(x, 262, 4, 2, gold);
  }
  for (let j = 0; j < 25; j++)
    r(
      (j * 17) % 220,
      290 + ((j * 11) % 32),
      9,
      1,
      j % 2 ? '#67bac4' : '#92d3cf',
    );
  return canvas;
}

export function Campus({ companies, activeId, onVisit, onClose, Face }) {
  if (!companies.length) return null;
  return createPortal(
    <CampusMap {...{ companies, activeId, onVisit, onClose, Face }} />,
    document.body,
  );
}
const directions = {
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  arrowup: [0, -1],
  arrowdown: [0, 1],
  arrowleft: [-1, 0],
  arrowright: [1, 0],
};
function CampusMap({ companies, activeId, onVisit, onClose, Face }) {
  const atlas = document.body.dataset.office === 'atlas';
  const people = useRef(new Map()),
    player = useRef();
  const start = Math.max(
    0,
    companies.findIndex((c) => c.id === activeId),
  );
  const [focus, setFocus] = useState(start);
  const [moving, setMoving] = useState(false);
  const modal = useRef(),
    stage = useRef(),
    canvas = useRef(),
    badges = useRef(new Map());
  const hero = useRef({ x: center(start), y: 456, dir: 'N', step: 0 });
  const target = useRef(null),
    keys = useRef(new Set()),
    world = useRef({ camera: 0, scale: 1 });
  const count = companies.length,
    selected = companies[focus] || companies[0];
  const identities = companies.map((c) => c.id).join('|');
  const visit = () => onVisit(selected.id);
  function stop() {
    target.current = null;
    keys.current.clear();
    setMoving(false);
  }
  function go(index) {
    index = clip(index, 0, count - 1);
    setFocus(index);
    keys.current.clear();
    target.current = { x: center(index), y: 413, office: index };
    setMoving(true);
  }
  useLayoutEffect(() => {
    const el = modal.current;
    el.showModal();
    canvas.current.focus({ preventScroll: true });
    window.addEventListener('blur', stop);
    return () => {
      el.close();
      window.removeEventListener('blur', stop);
    };
  }, []);
  useLayoutEffect(() => {
    const display = canvas.current,
      ctx = display.getContext('2d'),
      p = hero.current;
    const tiles = new Map(),
      reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let width,
      height,
      scale,
      ratio,
      last = performance.now(),
      id,
      time = 0;
    function size() {
      width = stage.current.clientWidth;
      height = stage.current.clientHeight;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      display.width = width * ratio;
      display.height = height * ratio;
      scale = Math.max(0.46, height / HEIGHT);
      ctx.imageSmoothingEnabled = atlas;
    }
    const resize = new ResizeObserver(size);
    resize.observe(stage.current);
    size();
    const boundX = (x) => clip(x, 68, count * LOT - 68);
    const advance = (dt) => {
      let dx = 0,
        dy = 0;
      for (const k of keys.current) {
        dx += directions[k][0];
        dy += directions[k][1];
      }
      const goal = target.current;
      if (goal) {
        dx = goal.x - p.x;
        dy = goal.y - p.y;
      }
      const distance = Math.hypot(dx, dy);
      const speed = goal ? Math.min(1150, Math.max(215, distance * 1.7)) : 220;
      const step = Math.min(distance || 0, speed * dt);
      const delta = goal ? step : speed * dt;
      if (distance > 0) {
        p.x = boundX(p.x + (dx / distance) * delta);
        p.y = clip(p.y + (dy / distance) * delta, EDGE, WATER);
        p.step += delta;
        p.dir =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? 'E'
              : 'W'
            : dy > 0
              ? 'S'
              : 'N';
      }
      if (goal && distance <= step + 0.01) {
        if (goal.office != null) p.dir = 'N';
        target.current = null;
        setMoving(false);
      }
      if (goal?.office == null) setFocus(nearest(p.x, count));
      return distance > 0;
    };
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      time += dt;
      last = now;
      const walking = advance(dt);
      const camera = p.x - width / (2 * scale);
      const top = (height - HEIGHT * scale) / 2;
      world.current = { camera, scale, top };
      const first = Math.floor(camera / LOT),
        lastLot = Math.floor((camera + width / scale) / LOT);
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, ratio * top);
      const visible = new Set();
      for (let n = first; n <= lastLot; n++) {
        const live = n >= 0 && n < count;
        const key = live ? n % 6 : -1;
        if (!tiles.has(key))
          tiles.set(key, atlas ? atlasLot(key, LOT, HEIGHT) : lot(key, live));
        const u = n * LOT - camera;
        ctx.drawImage(tiles.get(key), Math.floor(u), 0, LOT + 1, HEIGHT);
        if (!reduce && !atlas) {
          ctx.fillStyle = '#e8fff5a0';
          for (let j = 0; j < 5; j++)
            ctx.fillRect(u + ((time * 20 + j * 78) % 420), 585 + j * 12, 14, 2);
        }
        if (!live) continue;
        visible.add(n);
        const anchor = u + LOT / 2;
        const badge = badges.current.get(n);
        if (badge) {
          badge.style.display = 'flex';
          badge.style.transform =
            'translate(' +
            Math.round(anchor * scale) +
            'px,' +
            Math.max(8, Math.round(top + 53 * scale)) +
            'px) translateX(-50%)';
        }
        if (atlas) {
          const pin = people.current.get(n);
          if (pin) {
            pin.hidden = false;
            pin.style.transform =
              'translate(' +
              (anchor + 40) * scale +
              'px,' +
              (top + 392 * scale) +
              'px) translate(-50%, -100%)';
          }
          continue;
        }
        ctx.save();
        ctx.translate(Math.round(anchor + 40), 392);
        ctx.scale(1.2, 1.2);
        ctx.translate(-24, -50);
        drawPerson(
          ctx,
          face(n),
          'S',
          'idle',
          reduce ? 0 : Math.floor(time * 3) + n,
        );
        ctx.restore();
      }
      for (const [n, b] of badges.current)
        if (!visible.has(n)) b.style.display = 'none';
      if (atlas) {
        for (const [n, pin] of people.current)
          if (!visible.has(n)) pin.hidden = true;
      }
      if (target.current) {
        const a = target.current.x - camera,
          b = target.current.y;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(a, b, 15, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = paper;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(a, b, 12, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const x = Math.round(p.x - camera),
        y = Math.round(p.y);
      if (atlas) {
        const lift =
          walking && !reduce ? Math.abs(Math.sin(p.step / 14)) * 3 : 0;
        player.current.style.transform =
          'translate(' +
          x * scale +
          'px,' +
          (top + y * scale - lift) +
          'px) translate(-50%, -100%)';
        id = requestAnimationFrame(frame);
        return;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.2, 1.2);
      ctx.translate(-24, -50);
      drawPerson(
        ctx,
        5,
        p.dir,
        walking ? 'walk' : 'idle',
        walking ? Math.floor(p.step / 8) : reduce ? 0 : Math.floor(time * 3),
      );
      ctx.restore();
      const y0 = y - 77 + (reduce ? 0 : Math.round(2 * Math.sin(time * 3)));
      ctx.fillStyle = ink;
      for (let j = 0; j < 5; j++)
        ctx.fillRect(x - 12 + j * 2, y0 + j * 3, 24 - 4 * j, 3);
      ctx.fillStyle = gold;
      for (let j = 0; j < 3; j++)
        ctx.fillRect(x - 8 + j * 2, y0 + 2 + j * 3, 16 - 4 * j, 3);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
    };
  }, [identities, atlas]);
  function tap(e) {
    const rect = canvas.current.getBoundingClientRect();
    const { camera, scale, top } = world.current;
    const x = (e.clientX - rect.left) / scale + camera,
      y = (e.clientY - rect.top - top) / scale;
    const index = nearest(x, count);
    if (y < EDGE || (y <= 400 && Math.abs(x - center(index) - 40) < 30)) {
      go(index);
      return;
    }
    target.current = {
      x: clip(x, 68, count * LOT - 68),
      y: clip(y, EDGE, WATER),
    };
    keys.current.clear();
    setMoving(true);
  }
  function keyboard(e, down) {
    e.stopPropagation();
    if (e.target.tagName === 'SELECT' || e.altKey || e.ctrlKey || e.metaKey)
      return;
    const k = e.key.toLowerCase();
    if (directions[k]) {
      e.preventDefault();
      if (down) {
        target.current = null;
        keys.current.add(k);
        setMoving(true);
      } else {
        keys.current.delete(k);
        if (!keys.current.size) setMoving(false);
      }
    } else if (down && !e.repeat && k === 'e') {
      e.preventDefault();
      visit();
    }
  }
  return (
    <dialog
      className="campus"
      ref={modal}
      aria-label="Company campus"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => keyboard(e, true)}
      onKeyUp={(e) => keyboard(e, false)}
    >
      <div className="cp-top">
        <div className="cp-brand">
          <Building2 />
          <strong>Company campus</strong>
        </div>
        <div className="cp-route">
          <MapPin />
          <span>
            {count} {count === 1 ? 'office' : 'offices'}
          </span>
        </div>
        <div className="cp-select">
          <span>Directory</span>
          <ChevronDown />
          <select
            value={focus}
            aria-label="Company directory"
            onFocus={stop}
            onChange={(e) => {
              go(Number(e.target.value));
              e.target.blur();
              canvas.current.focus();
            }}
          >
            {companies.map((c, i) => (
              <option key={c.id} value={i}>
                {c.name} · {c.ceo}
              </option>
            ))}
          </select>
        </div>
        <button
          className="cp-close"
          aria-label="Close campus"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <div className="cp-map" ref={stage}>
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="Walk on the promenade with the arrow keys or WASD, or tap a destination. Press E to enter."
          onClick={tap}
        />
        {atlas && (
          <>
            {companies.map((c, i) => (
              <div
                key={c.id}
                className="cp-portrait"
                hidden
                aria-hidden="true"
                ref={(el) => {
                  if (el) people.current.set(i, el);
                  else people.current.delete(i);
                }}
              >
                <Face i={face(i)} size={36} />
              </div>
            ))}
            <div className="cp-portrait cp-you" ref={player} aria-hidden="true">
              <Face i={5} size={42} />
            </div>
          </>
        )}
        {companies.map((c, i) => (
          <button
            type="button"
            key={c.id}
            ref={(el) => {
              if (el) badges.current.set(i, el);
              else badges.current.delete(i);
            }}
            className={'cp-sign' + (focus === i ? ' cp-current' : '')}
            title={'Walk to ' + c.name}
            aria-label={'Walk to ' + c.name}
            onClick={() => go(i)}
          >
            <span style={atlas ? undefined : { background: TRIM[i % 6] }}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <div>
              <b>{c.name}</b>
              <span>CEO · {c.ceo}</span>
            </div>
          </button>
        ))}
        <div className="cp-hint">
          <Footprints />
          <span className="cp-desktop">
            WASD or arrows to walk · E to enter
          </span>
          <span className="cp-mobile">Tap a building to walk there</span>
        </div>
      </div>
      <div className="cp-footer">
        <div className="cp-controls">
          <button
            aria-label="Previous company"
            disabled={focus === 0}
            onClick={() => go(focus - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Next company"
            disabled={focus === count - 1}
            onClick={() => go(focus + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="cp-detail" aria-live="polite">
          <Face i={face(focus)} size={48} />
          <div>
            <strong>{selected.name}</strong>
            <span>
              CEO · {selected.ceo} <i>·</i> {selected.projects}{' '}
              {selected.projects === 1 ? 'project' : 'projects'}
            </span>
          </div>
        </div>
        <div className="cp-actions">
          <button
            className="cp-walk"
            onClick={() => (moving ? stop() : go(focus))}
          >
            <Footprints />
            {moving ? 'Stop' : 'Walk to CEO'}
          </button>
          <button
            className="cp-visit"
            onClick={visit}
            title={'Visit ' + selected.ceo + ' at ' + selected.name}
          >
            <DoorOpen />
            Visit CEO
            <ArrowRight />
          </button>
        </div>
      </div>
    </dialog>
  );
}
