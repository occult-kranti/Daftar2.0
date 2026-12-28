import { Texture, Rectangle } from 'pixi.js';
export function atlas(count, w, h, cols, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = (w + 4) * cols;
  canvas.height = (h + 4) * Math.ceil(count / cols);
  if (Math.max(canvas.height, canvas.width) > 2048) throw Error('Split atlas');
  const ctx = canvas.getContext('2d'),
    frames = [];
  for (let i = 0; i < count; i++) {
    const x = (i % cols) * (w + 4) + 2,
      y = Math.floor(i / cols) * (h + 4) + 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    paint(ctx, i);
    ctx.restore();
    frames.push(new Rectangle(x, y, w, h));
  }
  const { source } = Texture.from(canvas);
  source.scaleMode = 'nearest';
  return frames.map((frame) => new Texture({ source, frame }));
}
