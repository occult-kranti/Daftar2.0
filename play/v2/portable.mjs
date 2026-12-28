import { build } from 'esbuild';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
await rm('dist/portable', { force: true, recursive: true });
await build({
  entryPoints: ['play/main.jsx'],
  bundle: true,
  minify: true,
  format: 'esm',
  outdir: 'dist/portable',
  splitting: true,
  loader: { '.woff2': 'file', '.webp': 'file' },
  define: { 'process.env.NODE_ENV': '"production"', __PORTABLE__: 'true' },
  plugins: [
    {
      name: 'offline',
      setup(b) {
        b.onResolve({ filter: /sync\/client\.js$/ }, () => ({
          path: resolve('play/v2/browser.js'),
        }));
      },
    },
  ],
});
await writeFile(
  'dist/portable/index.html',
  (await readFile('play/index.html', 'utf8')).replaceAll('"/main.', '"./main.'),
);
import { readdir } from 'node:fs/promises';
const files = await readdir('dist/portable');
for (const f of files.filter((f) => f.endsWith('.js'))) {
  const content = await readFile('dist/portable/' + f, 'utf8');
  if (
    /api\.openai\.com|api\.anthropic\.com|DAFTAR_.*_KEY|\/api\/work\//.test(
      content,
    )
  )
    throw Error('Check public bundle ' + f);
}
console.log(files.length, 'files built for browser-only use');

await (
  await import('node:fs/promises')
).copyFile(
  'node_modules/@wllama/wllama/esm/wasm/wllama.wasm',
  'dist/portable/wllama.wasm',
);
