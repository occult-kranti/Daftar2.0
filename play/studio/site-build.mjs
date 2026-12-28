import { build } from 'esbuild';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
const web = process.argv.includes('--public-office');
const root = resolve(web ? 'dist/web' : 'dist/site');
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
    webp: 'image/webp',
  }[file.split('.').pop()];
  if (!type) continue;
  const compress = !file.endsWith('.woff2') && !file.endsWith('.webp');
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
  root + '/drizzle/0001_director.sql',
  await readFile('play/director/0001_director.sql'),
);
await writeFile(
  root + '/drizzle/0002_accounts.sql',
  await readFile('play/director/0002_accounts.sql'),
);
await writeFile(
  root + '/drizzle/0003_connections.sql',
  await readFile('play/director/0003_connections.sql'),
);
const endpoint = web
  ? "import {web} from './play/director/web.mjs'"
  : "import {route} from './play/studio/site-worker.mjs'";
const worker = await build({
  stdin: {
    contents: `${endpoint}
const assets=${JSON.stringify(assets)}
export default {fetch(req,env,ctx){return ${web ? 'web(req,env,assets,ctx)' : 'route(req,env,assets,fetch,ctx)'}}}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
});
await writeFile(root + '/server/index.js', worker.outputFiles[0].contents);
console.log('Worker bytes', (await readFile(root + '/server/index.js')).length);
await mkdir(root + '/drizzle/meta', { recursive: true });
await writeFile(
  root + '/drizzle/meta/_journal.json',
  await readFile('play/director/journal.json'),
);
