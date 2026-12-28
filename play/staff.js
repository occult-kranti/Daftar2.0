import { directory } from './v2/directory.js';
import { atlas } from './atlas.js';
import { drawPerson } from './art/index.js';
import { Sprite } from 'pixi.js';
export const names = [
  'Daisy',
  'Arthur',
  'Henry',
  'Inez',
  'Nora',
  'You',
  'Donna',
];
export const depts = directory.map((row) => row[0]);
export const ids = [0, 1, 2, 3, 4, 6];
import { poseFrames, canonicalFrame, TRIM } from './art/index.js';
export function staff(scene, layout, map, select) {
  const cells = [],
    lookup = {},
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  for (let i = 0; i < 7; i++)
    for (const d of 'NESW')
      for (const [s, n] of Object.entries(poseFrames)) {
        for (const f of n) {
          lookup[i + d + s + f] = cells.length;
          cells.push([i, d, s, f]);
        }
      }
  const frames = atlas(cells.length, 48, 56, 28, (c, i) =>
    drawPerson(c, ...cells[i]),
  );
  function label(cls, txt, i) {
    const el = document.createElement('button');
    el.className = cls;
    el.textContent = txt;
    el.style.setProperty('--dept', TRIM[ids.indexOf(i)] || '#feca58');
    el.onpointerdown = (e) => e.stopPropagation();
    el.onclick = (e) => {
      e.stopPropagation();
      select(i);
    };
    map.appendChild(el);
    return el;
  }
  const bodies = names.map((name, i) => {
    const s = scene.addChild(new Sprite(frames[0])),
      r = layout.rooms[ids.indexOf(i)];
    s.anchor.set(0.5, 50 / 56);
    s.position.set(r ? r.x * 32 + 192 : 1040, r ? r.y * 32 + 168 : 656);
    s.scale.set(1.38);
    const tag = label('name', name, i),
      title = r && label('dept', depts[r.id], i);
    if (i === 5) tag.classList.add('you');
    const bubble = label('bubble', '', i);
    bubble.hidden = true;
    const meter = document.createElement('span');
    meter.className = 'mini';
    tag.append(meter);
    return Object.assign(s, {
      meter,
      bubble,
      tag,
      title,
      r,
      dir: 'S',
      activity: 'idle',
    });
  });
  function update(time) {
    bodies.forEach((s, i) => {
      const st = s.activity,
        fr = reduce.matches
          ? 0
          : canonicalFrame(
              st,
              time / (st === 'walk' ? 62.5 : st === 'idle' ? 300 : 150),
            );
      s.texture = frames[lookup[i + s.dir + st + fr]];
      if (s.tag.dataset.state !== st) {
        s.tag.dataset.state = st;
        s.tag.setAttribute('aria-label', names[i] + ' · ' + st);
      }
      const move = (tag, x, y) => {
        const p = scene.toGlobal({ x, y });
        const transform =
          'translate(-50%,-50%) translate(' +
          Math.round(p.x) +
          'px,' +
          Math.round(p.y) +
          'px)';
        if (tag.old !== transform) tag.style.transform = tag.old = transform;
      };
      move(
        s.tag,
        s.x + (i === 5 ? 42 / scene.scale.x : 0),
        s.y + (i === 5 ? -15 : 20) / scene.scale.x,
      );
      if (!s.bubble.hidden) move(s.bubble, s.x, s.y - 65 - 16 / scene.scale.x);
      if (s.title) move(s.title, s.x, s.r.y * 32 + 2);
    });
  }
  return { bodies, update, frames, lookup };
}
