import { addEntity, addComponent } from 'bitecs';
import { Particle, ParticleContainer, Texture, Sprite } from 'pixi.js';
export function stress({
  app,
  world,
  frames,
  lookup,
  metrics,
  bench,
  pos,
  size,
}) {
  if (metrics.adapter === 'Canvas') {
    // Move independently from the mostly static office underneath.
    const buffer = document.createElement('canvas');
    buffer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    app.canvas.after(buffer);
    const c = buffer.getContext('2d');
    const crowd = bench === 'staff' || bench === 'mixed';
    const actors = Array.from({ length: crowd ? 200 : 0 }, () => {
      const e = addEntity(world);
      addComponent(world, e, pos);
      return e;
    });
    const count = bench === 'staff' ? 0 : bench === 'mixed' ? 9800 : 10000;
    const ids = Array.from({ length: count }, (_, i) => {
      const id = addEntity(world);
      addComponent(world, id, pos);
      pos.x[id] = ((i % 100) + 0.5) / 100;
      pos.y[id] = (Math.floor(i / 100) + 0.5) / 100;
      return id;
    });
    let data, pixels;
    app.ticker.add((t) => {
      const [w, h] = size();
      if (!data || buffer.width !== w || buffer.height !== h) {
        buffer.width = w;
        buffer.height = h;
        c.imageSmoothingEnabled = false;
        data = c.createImageData(w, h);
        pixels = new Uint32Array(data.data.buffer);
      }
      if (count) pixels.fill(0);
      for (const id of ids) {
        pos.x[id] = (pos.x[id] + t.deltaMS * 0.00004) % 1;
        const x = Math.floor(pos.x[id] * (w - 4)),
          y = Math.floor(pos.y[id] * (h - 4));
        for (let a = y * w + x, i = 0; i < 4; i++, a += w)
          pixels[a] =
            pixels[a + 1] =
            pixels[a + 2] =
            pixels[a + 3] =
              0xff3561c9;
      }
      if (count) c.putImageData(data, 0, 0);
      else c.clearRect(0, 0, w, h);
      const now = performance.now();
      for (let i = 0; i < actors.length; i++) {
        const id = actors[i],
          tex =
            frames[
              lookup[(i % 7) + 'Swalk' + ((Math.floor(now / 62.5) + i) % 8)]
            ];
        const x = (pos.x[id] = Math.round(
          (((i % 20) + 0.5) * w) / 20 + Math.sin(i + now / 400) * 4,
        ));
        const y = (pos.y[id] = Math.round(
          ((Math.floor(i / 20) + 0.86) * h) / 10,
        ));
        c.drawImage(
          tex.source.resource,
          tex.frame.x,
          tex.frame.y,
          48,
          56,
          x - 24,
          y - 50,
          48,
          56,
        );
        c.fillStyle = i % 7 ? '#19beab' : '#ac2026';
        c.fillRect(x + 10, y - 41, 12, 7);
      }
      metrics.draws = (count ? 1 : 0) + actors.length * 2;
    });
    return;
  }
  if (bench !== 'staff') {
    const layer = app.stage.addChild(
      new ParticleContainer({ dynamicProperties: { position: true } }),
    );
    const sprites = [];
    for (let i = 0; i < (bench === 'mixed' ? 9800 : 10000); i++) {
      const id = addEntity(world);
      addComponent(world, id, pos);
      const s = new Particle({
        texture: Texture.WHITE,
        scaleX: 4 / Texture.WHITE.width,
        scaleY: 4 / Texture.WHITE.height,
        tint: 0xc96135,
      });
      layer.addParticle(s);
      pos.x[id] = ((i % 100) + 0.5) / 100;
      pos.y[id] = (Math.floor(i / 100) + 0.5) / 100;
      sprites.push([id, s]);
    }
    app.ticker.add((t) => {
      const [w, h] = size();
      for (const [id, s] of sprites) {
        pos.x[id] = (pos.x[id] + t.deltaMS * 0.00004) % 1;
        s.x = pos.x[id] * (w - 4);
        s.y = pos.y[id] * (h - 4);
      }
    });
  }
  if (['staff', 'mixed'].includes(bench)) {
    const actors = Array.from({ length: 200 }, (_, i) => {
      const id = addEntity(world);
      addComponent(world, id, pos);
      const s = app.stage.addChild(new Sprite(frames[0]));
      s.anchor.set(0.5, 0.9);
      const badge = app.stage.addChild(new Sprite(Texture.WHITE));
      badge.tint = i % 7 ? 0x19beab : 0xac2026;
      badge.width = 12;
      badge.height = 7;
      return { id, s, badge };
    });
    app.ticker.add((t) => {
      const [w, h] = size(),
        now = performance.now();
      actors.forEach(({ s, id, badge }, i) => {
        pos.x[id] = (((i % 20) + 0.5) * w) / 20 + Math.sin(i + now / 400) * 4;
        pos.y[id] = ((Math.floor(i / 20) + 0.86) * h) / 10;
        s.position.set(pos.x[id], pos.y[id]);
        badge.position.set(s.x + 10, s.y - 41);
        s.texture =
          frames[
            lookup[(i % 7) + 'Swalk' + ((Math.floor(now / 62.5) + i) % 8)]
          ];
      });
    });
  }
}
