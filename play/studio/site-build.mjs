import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
const root = resolve('dist/site');
const assets = {};
for (const file of await readdir('dist/portable')) {
  if (file.startsWith('noto-sans-jp-japanese-')) continue;
  let data = await readFile('dist/portable/' + file);
  if (file === 'main.css')
    data = Buffer.from(
      data
        .toString()
        .replace(/@font-face\{[^}]*noto-sans-jp-japanese-[^}]*\}/g, ''),
    );
  if (file === 'index.html')
    data = Buffer.from(
      data
        .toString()
        .replace('<head>', '<head><meta name="daftar-worker" content="3">'),
    );
  const type = {
    html: 'text/html;charset=utf-8',
    css: 'text/css',
    js: 'text/javascript',
    wasm: 'application/wasm',
    woff2: 'font/woff2',
  }[file.split('.').pop()];
  if (!type) continue;
  const compress = !file.endsWith('.woff2');
  assets[file] = [
    type,
    (compress ? gzipSync(data, { level: 9 }) : data).toString('base64'),
    compress,
  ];
}
await mkdir(root + '/server', { recursive: true });
await mkdir(root + '/drizzle', { recursive: true });
await writeFile(
  root + '/drizzle/0000_panel.sql',
  'CREATE TABLE panel_usage(day TEXT PRIMARY KEY, calls INTEGER NOT NULL);\n',
);
await writeFile(
  root + '/server/index.js',
  (await readFile('play/studio/site-worker.mjs', 'utf8')) +
    '\nconst assets=' +
    JSON.stringify(assets) +
    ';\nexport default {fetch(req,env){return route(req,env,assets)}};\n',
);
console.log('Worker bytes', (await readFile(root + '/server/index.js')).length);
