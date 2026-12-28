import { build } from 'esbuild';
import { readFile, writeFile, readdir } from 'node:fs/promises';
await build({
  entryPoints: ['play/server.mjs'],
  platform: 'node',
  target: 'node24',
  format: 'esm',
  bundle: true,
  minify: true,
  outfile: 'dist/office.mjs',
  banner: {
    js: "import {createRequire as nodeRequire} from 'node:module';const require=nodeRequire(import.meta.url);",
  },
  external: ['bufferutil', 'utf-8-validate'],
});
const lock = JSON.parse(await readFile('package-lock.json'));
let licenses = '';
for (const [folder, pkg] of Object.entries(lock.packages)) {
  if (!folder || pkg.dev) continue;
  const file = (await readdir(folder)).find((f) =>
    /^(license|licence|ofl)(\.txt|\.md)?$/i.test(f),
  );
  licenses +=
    '\n\n' +
    folder.split('node_modules/').pop() +
    ' ' +
    pkg.version +
    ' ' +
    (pkg.license || '') +
    '\n' +
    (file ? await readFile(folder + '/' + file, 'utf8') : '');
}
await writeFile('dist/third-party-notices.txt', licenses);
