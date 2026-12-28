// Pixi's CSP-compatible shader uniforms avoid dynamic code generation.
import 'pixi.js/unsafe-eval';
import { feedback } from './feedback.js';
import { atlas } from './atlas.js';
import { drawRoom } from './art/index.js';
import './style.css';
import { Application, Rectangle, Sprite, Texture, Container } from 'pixi.js';
import { createWorld, addEntity, addComponent } from 'bitecs';
const world = createWorld(),
  pos = { x: [], y: [] };
const app = new Application();
const map = document.querySelector('#map');
function rendererPreference() {
  const q = new URLSearchParams(location.search);
  if (q.has('canvas')) return 'canvas';
  if (q.has('gpu')) return 'webgpu';
  const gl = document.createElement('canvas').getContext('webgl2');
  const debug = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software/i.test(name) ? 'canvas' : 'webgpu';
}
await app.init({
  resizeTo: map,
  preference: rendererPreference(),
  background: 0x233d43,
});
map.append(app.canvas);
const scene = app.stage.addChild(new Container());
const args = new URLSearchParams(location.search);
const metrics = (window.metrics = {
  adapter: app.renderer.gl ? 'WebGL' : app.renderer.gpu ? 'WebGPU' : 'Canvas',
});
const size = () => [map.clientWidth, map.clientHeight];
let zoom = 1;
function fit() {
  const [w, h] = size();
  scene.pivot.set(1024, 640);
  scene.position.set(w / 2, h / 2);
  scene.scale.set(
    (zoom = Math.max(0.5, Math.min(2, w / 1400, (h - 124) / 790))),
  );
  useOffice.setState({ zoom });
}
new ResizeObserver(fit).observe(map);
fit();
function scale(z, x = map.clientWidth / 2, y = map.clientHeight / 2) {
  const next = Math.max(0.5, Math.min(2, z));
  scene.x = x - ((x - scene.x) * next) / zoom;
  scene.y = y - ((y - scene.y) * next) / zoom;
  scene.scale.set((zoom = next));
  useOffice.setState({ zoom });
}
map.onwheel = (e) => {
  e.preventDefault();
  scale(
    zoom * Math.exp(-e.deltaY * 0.001),
    e.clientX,
    e.clientY - map.getBoundingClientRect().top,
  );
};
const pointers = new Map();
let pinch = 0,
  dragged = false;
const distance = () => {
  const [a, b] = pointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
};
map.onpointerdown = (e) => {
  if (e.target !== app.canvas) return;
  map.setPointerCapture(e.pointerId);
  if (!pointers.size) dragged = false;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    pinch = distance();
    dragged = true;
  }
};
map.onpointercancel = map.onpointerup = (e) => pointers.delete(e.pointerId);
map.onpointermove = (e) => {
  const old = pointers.get(e.pointerId);
  if (!old) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = pointers.values(),
      next = distance();
    if (pinch > 0)
      scale(
        (zoom * next) / pinch,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2 - map.getBoundingClientRect().top,
      );
    pinch = next;
    return;
  }
  if (origin && Math.hypot(e.clientX - origin[0], e.clientY - origin[1]) > 5)
    dragged = true;
  scene.x = Math.max(0, Math.min(map.clientWidth, scene.x + e.clientX - old.x));
  scene.y = Math.max(
    0,
    Math.min(map.clientHeight, scene.y + e.clientY - old.y),
  );
};
map.ondblclick = fit;
function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  draw(c);
  const t = Texture.from(canvas);
  t.source.scaleMode = 'nearest';
  return t;
}
const floor = texture(512, 512, (c) => {
  c.fillStyle = '#304f54';
  c.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32)
    for (let x = 0; x < 512; x += 32) {
      c.fillStyle = '#35575a';
      c.fillRect(x, y, 31, 31);
      c.fillStyle = '#517174';
      c.fillRect(x, y, 2, 2);
    }
});
for (let y = 0; y < 1280; y += 512)
  for (let x = 0; x < 2048; x += 512) {
    const s = scene.addChild(
      new Sprite(
        y === 1024
          ? new Texture({
              source: floor.source,
              frame: new Rectangle(0, 0, 512, 256),
            })
          : floor,
      ),
    );
    s.position.set(x, y);
    s.cullable = true;
  }
const rooms = atlas(6, 384, 288, 3, (c, i) => drawRoom(c, i));
for (let i = 0; i < 6; i++) {
  const e = addEntity(world);
  addComponent(world, e, pos);
  pos.x[e] = (12 + (i % 3) * 14) * 32;
  pos.y[e] = (9 + Math.floor(i / 3) * 13) * 32;
  const room = scene.addChild(new Sprite(rooms[i]));
  room.width = 384;
  room.height = 288;
  room.position.set(pos.x[e], pos.y[e]);
}
const bench = args.get('bench');
let times = [],
  draws = 0;
const gl = app.renderer.gl;
if (gl && args.has('bench'))
  for (const name of [
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ]) {
    if (gl[name]) {
      const original = gl[name].bind(gl);
      gl[name] = (...args) => {
        draws++;
        return original(...args);
      };
    }
  }
app.ticker.add((t) => {
  if (gl && args.has('bench')) metrics.draws = draws;
  draws = 0;
  times.push(t.elapsedMS);
  if (times.length > 180) times.shift();
  metrics.frames = times.length;
  metrics.fps = +(
    (times.length * 1000) /
    times.reduce((a, b) => a + b)
  ).toFixed(1);
  metrics.p95ms = +times
    .slice()
    .sort((a, b) => a - b)
    [Math.ceil(times.length * 0.95) - 1].toFixed(1);
});
import { seed, place, types, inspect, route } from './layout.js';
let lastLayout,
  layout = seed(),
  tool = null,
  info = inspect(layout),
  history = [];
const edits = scene.addChild(new Container());
const materials = atlas(4, 32, 32, 4, (c, i) => {
  c.fillStyle = ['#27363c', '#366975', '#613f32', '#c6ac83'][i];
  c.fillRect(0, 0, 32, 32);
  c.fillStyle = ['#647982', '#a7e3e3', '#b0794d', '#e4cb9e'][i];
  c.fillRect(1, 1, 30, i === 3 ? 30 : 23);
  c.fillStyle = ['#879694', '#e2ffff', '#e8bc69', '#b9a17c'][i];
  c.fillRect(1, 1, 30, 3);
  if (i === 1) {
    c.fillRect(8, 6, 2, 15);
    c.fillRect(13, 6, 1, 15);
  }
  if (i === 2) c.fillRect(23, 14, 5, 4);
});
function applyLayout(l, save = true) {
  const next = inspect(l);
  if (save) {
    history = [...history.slice(-19), layout];
  }
  layout = l;
  info = next;
  edits.removeChildren().forEach((s) => s.destroy());
  for (const { x, y, type } of layout.tiles) {
    const s = edits.addChild(new Sprite(materials[types.indexOf(type)]));
    s.position.set(x * 32, y * 32);
  }
}

let origin;
map.addEventListener('pointerdown', (e) => (origin = [e.clientX, e.clientY]));
const msg = document.body.appendChild(document.createElement('output'));
function notify(text) {
  msg.textContent = text;
  clearTimeout(msg.timer);
  msg.timer = setTimeout(() => (msg.textContent = ''), 3300);
}
function edit(l) {
  try {
    inspect(l);
    l = {
      version: 1,
      rooms: seed().rooms,
      tiles: l.tiles
        .map(({ x, y, type }) => ({ x, y, type }))
        .sort((a, b) => a.y - b.y || a.x - b.x),
    };
    if (!sync.publish(l)) throw Error('Connect as manager to edit');
    applyLayout(l);
    notify(
      'Floor saved · +' + Math.round(info.bonus * 100) + '% walking speed',
    );
  } catch (e) {
    notify(e.message);
  }
}
function undo() {
  if (history.length) {
    const l = history.at(-1);
    if (!sync.publish(l)) return;
    history.pop();
    applyLayout(l, false);
  }
}
function save() {
  const a = document.createElement('a');
  a.download = 'daftar-floor.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(layout)]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function load() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async () => {
    try {
      const f = input.files[0];
      if (f.size > 150000) throw Error();
      edit(JSON.parse(await f.text()));
    } catch {
      notify('Invalid layout file');
    }
  };
  input.click();
}
const tools = document.createElement('div');
tools.className = 'tools';
document.body.append(tools);
for (const type of [...types, 'Undo', 'Save', 'Load']) {
  const b = document.createElement('button');
  b.textContent = type;
  b.onclick = () => {
    if (type === 'Undo') undo();
    else if (type === 'Save') save();
    else if (type === 'Load') load();
    else {
      tool = tool === type ? null : type;
      for (const el of tools.children)
        el.setAttribute('aria-pressed', String(el.textContent === tool));
      notify(tool || 'Walk');
    }
  };
  tools.append(b);
}
map.onclick = (e) => {
  if (
    dragged ||
    !origin ||
    Math.hypot(e.clientX - origin[0], e.clientY - origin[1]) > 5
  )
    return;
  const p = scene.toLocal({ x: e.offsetX, y: e.offsetY });
  if (tool)
    edit(place(layout, Math.floor(p.x / 32), Math.floor(p.y / 32), tool));
  else {
    const j = bodies.findIndex(
      (b) => Math.abs(b.x - p.x) < 32 && Math.abs(b.y - 28 - p.y) < 40,
    );
    if (j >= 0) select(j);
    else walk(p.x >> 5, p.y >> 5);
  }
};
import { staff, names, ids } from './staff.js';
let selected = null,
  path = [];
function select(i) {
  const last = selected;
  selected = i;
  if (i !== null && i !== 5) {
    const point = scene.toGlobal(bodies[i].position);
    if (
      point.x < 42 ||
      point.y < 100 ||
      point.x > map.clientWidth - 42 ||
      point.y > map.clientHeight - 70
    ) {
      scene.x += map.clientWidth / 2 - point.x;
      scene.y += map.clientHeight / 2 - point.y;
    }
  }
  document.querySelector('aside')?.scrollTo(0, 0);
  if (i == null) bodies[last]?.tag.focus();
  useOffice.setState({ focus: i, jobId: null, compose: false });
  for (const [j, b] of bodies.entries())
    b.tag.classList.toggle('active', j === i);
  if (i === 5) useOffice.setState({ focus: null });
}
const { bodies, update, frames, lookup } = staff(scene, layout, map, select);
const player = bodies[5];
function walk(x, y) {
  const start = [player.x >> 5, player.y >> 5];
  path = route(layout, start, [x, y], info.cells).slice(1);
  if (!path.length) notify('Choose a clear floor tile');
}
import { hasDirector } from './director/Director.jsx';
window.onkeydown = (e) => {
  if (document.querySelector('dialog[open]') || e.defaultPrevented || e.isComposing) return;
  if(hasDirector && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.target.closest?.('textarea,input,select,[contenteditable]') && useOffice.getState().role==='manager') {
    const dest={t:{tab:'Chat'},c:{tab:'Projects',campus:true},r:{tab:'Runs'}}[e.key.toLowerCase()]
    if(dest){e.preventDefault();useOffice.setState({director:dest});return}
  }
  if (
    e.key.toLowerCase() === 'n' &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.target.matches('input,textarea,select')
  ) {
    if (useOffice.getState().role === 'manager')
      useOffice.setState({ studio: { tab: 'Brief' } });
    return;
  }
  if (e.key === 'Escape') {
    select(null);
    tool = null;
    tools.hidden = true;
    useOffice.setState({ build: false });
    return;
  }
  if (e.target.matches('input,textarea,select')) return;
  const i =
    [
      'arrowup',
      'arrowright',
      'arrowdown',
      'arrowleft',
      'w',
      'd',
      's',
      'a',
    ].indexOf(e.key.toLowerCase()) % 4;
  if (i >= 0) {
    e.preventDefault();
    walk(
      (player.x >> 5) + [0, 1, 0, -1][i],
      (player.y >> 5) + [-1, 0, 1, 0][i],
    );
  }
};
app.ticker.add((t) => {
  player.activity = path.length ? 'walk' : 'idle';
  if (path.length) {
    const [x, y] = path[0],
      dx = x * 32 + 16 - player.x,
      dy = y * 32 + 16 - player.y,
      d = Math.hypot(dx, dy),
      step = t.deltaMS * 0.128 * (1 + info.bonus);
    if (info.cells[y * 64 + x]) path = [];
    else if (d <= step) {
      player.x += dx;
      player.y += dy;
      path.shift();
    } else {
      player.dir =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';
      player.x += (dx * step) / d;
      player.y += (dy * step) / d;
    }
  }
  update(performance.now());
});
import { mount, useOffice } from './panel.jsx';
tools.hidden = true;
mount({
  headers,
  comment: (text) => sync.comment(text),
  request,
  refresh: () => refresh(),
  command,
  select,
  scale,
  fit,
  build: (value) => {
    tools.hidden = !value;
    tool = null;
    for (const b of tools.children) b.setAttribute('aria-pressed', 'false');
  },
  layout: () => layout,
  notify,
});
import { observe, request } from './work.js';
const refresh = observe(useOffice, paint);
async function command(data) {
  try {
    const { job } = await request('command', {
      ...data,
      idempotencyKey: crypto.randomUUID(),
    });
    await refresh();
    feedback(data.action, job);
    return job;
  } catch (e) {
    notify(e.message);
  }
}
let expirePlan;
useOffice.subscribe((s, p) => {
  if (s.studioRun !== p.studioRun) paint(s.jobs, s.planning);
});
function paint(jobs, planning) {
  clearTimeout(expirePlan);
  if (planning)
    expirePlan = setTimeout(
      () => paint(useOffice.getState().jobs),
      Math.max(0, planning.leaseUntil - Date.now()),
    );
  ids.forEach((i) => {
    const mine = jobs.filter(
      (j) => j.employee === names[i].toLowerCase() && j.status !== 'archived',
    );
    const job = mine.find((j) => j.status === 'blocked') || mine[0],
      b = bodies[i];
    b.activity =
      {
        blocked: 'blocked',
        review: 'review',
        verified: 'review',
        draft: 'pending',
        working: 'working',
      }[job?.status] || 'idle';
    const working =
      planning?.employee === names[i].toLowerCase() &&
      planning.leaseUntil > Date.now() &&
      !job?.blocker;
    if (
      useOffice.getState().studioRun?.active.includes(names[i].toLowerCase())
    ) {
      b.activity = 'working';
      b.bubble.hidden = false;
      b.bubble.textContent = 'In panel…';
      return;
    }
    if (working) b.activity = 'working';
    b.bubble.hidden = !job?.blocker && !working && job?.status !== 'working';
    b.bubble.textContent =
      job?.blocker ||
      (working ? 'Planning…' : job?.status === 'working' ? 'Writing…' : '');
    b.meter.replaceChildren(
      ...(job?.steps || []).map((s) => {
        const e = document.createElement('i');
        if (s.done) e.className = 'done';
        return e;
      }),
    );
  });
}
import { connect, headers } from './sync/client.js';
const peerTags = new Map();
const sync = connect({
  onRole: (actor) => {
    useOffice.setState({ role: actor.role });
    refresh();
    if (actor.role !== 'manager') {
      tools.hidden = true;
      tool = null;
      history = [];
    }
  },
  onLayout: (l) => {
    try {
      if (JSON.stringify(l) !== JSON.stringify(layout)) history = [];
      applyLayout(l, false);
      if (info.cells[(player.y >> 5) * 64 + (player.x >> 5)]) {
        path = [];
        player.position.set(1040, 656);
      }
    } catch (e) {
      notify(e.message);
    }
  },
  onPresence: (peers) => {
    for (const [key, tag] of peerTags)
      if (!peers.find((p) => p.id === key)) {
        tag.remove();
        peerTags.delete(key);
      }
    for (const p of peers) {
      if (!peerTags.has(p.id)) {
        const tag = map.appendChild(document.createElement('span'));
        tag.className = 'peer';
        peerTags.set(p.id, tag);
      }
      const tag = peerTags.get(p.id);
      tag.textContent = '➤ ' + p.role;
      tag.point = p;
    }
  },
  onComments: (comments) => useOffice.setState({ comments }),
  onStatus: (status) => {
    if (status === 'offline') refresh();
    if (['denied', 'offline'].includes(status)) {
      useOffice.setState({ role: 'viewer', build: false });
      tools.hidden = true;
      tool = null;
      if (status === 'denied') {
        paint([]);
        applyLayout(seed(), false);
        useOffice.setState({
          jobs: [],
          budget: null,
          comments: [],
          memory: [],
          skills: [],
          profile: null,
        });
      }
    }
    useOffice.setState({ status });
    if (['conflict', 'invalid'].includes(status))
      notify('Floor changed · check your edit');
    if (status === 'denied') notify('Check your office credentials');
  },
});
map.addEventListener('pointermove', (e) => {
  const p = scene.toLocal({
    x: e.clientX,
    y: e.clientY - map.getBoundingClientRect().top,
  });
  sync.cursor(p.x, p.y);
});
app.ticker.add(() => {
  for (const tag of peerTags.values()) {
    const p = scene.toGlobal(tag.point);
    tag.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
  }
});

// Leave the last complete frame in the drawing buffer until the office changes.
if (metrics.adapter === 'Canvas') {
  app.ticker.remove(app.render, app);
  let previous = '';
  app.ticker.add(
    () => {
      const state = [
        scene.x,
        scene.y,
        zoom,
        app.screen.width,
        app.screen.height,
        player.x,
        player.y,
        ...bodies.map((b) => b.texture.uid),
      ].join('/');
      if (previous !== state || lastLayout !== layout) {
        app.render();
        previous = state;
        lastLayout = layout;
      }
    },
    undefined,
    -25,
  );
}
if (args.has('bench')) {
  const { stress } = await import('./stress.js');
  stress({ app, world, frames, lookup, metrics, bench, pos, size });
}
window.ready = true;
