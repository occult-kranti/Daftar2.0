import { build } from 'esbuild';
import { mkdir, copyFile, rm } from 'node:fs/promises';
await rm('dist/play', { recursive: true, force: true });
await mkdir('dist/play', { recursive: true });
await build({
  entryPoints: ['play/main.jsx'],
  bundle: true,
  outdir: 'dist/play',
  splitting: true,
  format: 'esm',
  minify: true,
  loader: { '.woff2': 'file', '.webp': 'file' },
  define: { __PORTABLE__: 'false', 'process.env.NODE_ENV': '"production"' },
});
await copyFile('play/index.html', 'dist/play/index.html');
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
let js = 0;
for (const file of await readdir('dist/play')) {
  if (!/\.(js|css|html)$/.test(file)) continue;
  const data = gzipSync(await readFile('dist/play/' + file), { level: 9 });
  await writeFile('dist/play/' + file + '.gz', data);
  if (file.endsWith('.js')) js += data.length;
}
console.log('Gzip bytes, including all JS chunks:', js);

await (
  await import('node:fs/promises')
).copyFile(
  'node_modules/@wllama/wllama/esm/wasm/wllama.wasm',
  'dist/play/wllama.wasm',
);
