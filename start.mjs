// Portable local launcher for the built archive. No network setup or downloads.
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
process.chdir(dirname(fileURLToPath(import.meta.url)));
if (Number(process.versions.node.split('.')[0]) < 24)
  throw Error('Use Node.js 24 or later.');
if (!existsSync('dist/office.mjs'))
  throw Error('Build first with npm ci and npm run build.');
if (process.argv.includes('--ai')) {
  const root = resolve(process.env.DAFTAR_MODEL_DIR || './local-model');
  process.env.DAFTAR_GGUF_PATH = resolve(root, 'model.gguf');
  if (!existsSync(process.env.DAFTAR_GGUF_PATH))
    throw Error('Set DAFTAR_MODEL_DIR using play/backend/PLANNER.md.');
  const child = spawnSync(process.execPath, ['start.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, NODE_PATH: resolve(root, 'node_modules') },
  });
  process.exit(child.status ?? 1);
}
process.env.DAFTAR_CLASSIC = '0';
await import('./dist/office.mjs');
