import { handleDirector, startDirector } from './director/node.mjs';
import { handleTurn } from './studio/turn.mjs';
import { handleGit } from './studio/git-local.mjs';
import { classic } from './office.mjs';
import { attach } from './sync/server.mjs';
import { inspect } from './layout.js';
import { actor } from './sync/auth.mjs';
import { handle } from './backend/index.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
const server = http.createServer(async (req, res) => {
  try {
    if (
      req.url.startsWith('/api/director/') &&
      (await handleDirector(req, res, actor(req)))
    )
      return;
    if (
      req.url.startsWith('/api/studio/git/') &&
      (await handleGit(req, res, actor(req)))
    )
      return;
    if (
      req.url.startsWith('/api/studio/turn') &&
      (await handleTurn(req, res, actor(req)))
    )
      return;
    if (
      req.url.startsWith('/api/work/') &&
      (await handle(req, res, actor(req)))
    )
      return;
    if (req.url === '/features') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          localPanel:
            Boolean(process.env.DAFTAR_GGUF_PATH) &&
            actor(req)?.role === 'manager',
          classic:
            process.env.DAFTAR_CLASSIC === '1' &&
            !process.env.DAFTAR_MANAGER_TOKEN &&
            !process.env.DAFTAR_VIEWER_TOKEN &&
            actor(req)?.role === 'manager',
          planner: Boolean(
            process.env.DAFTAR_GGUF_PATH || process.env.DAFTAR_OLLAMA_MODEL,
          ),
          git: process.env.DAFTAR_GIT_REPAIR === '1',
        }),
      );
      return;
    }
    if (await classic(req, res, actor(req))) return;
    const file = req.url.split('?')[0].slice(1) || 'index.html';
    if (!/^[\w.-]+\.(html|js|css|woff2|wasm|webp)$/.test(file)) throw Error();
    const gz =
      /\bgzip\b/.test(req.headers['accept-encoding'] || '') &&
      !file.endsWith('.woff2') &&
      !file.endsWith('.webp') &&
      !file.endsWith('.wasm');
    const data = await readFile('dist/play/' + file + (gz ? '.gz' : ''));
    if (gz) res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader(
      'Cache-Control',
      /-[A-Z0-9]{8}\./.test(file)
        ? 'private, max-age=31536000, immutable'
        : 'no-cache',
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.writeHead(200, {
      'Content-Type': {
        html: 'text/html',
        js: 'text/javascript',
        css: 'text/css',
        woff2: 'font/woff2',
        webp: 'image/webp',
        wasm: 'application/wasm',
      }[file.split('.').pop()],
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Unavailable');
  }
});
attach(server, { validate: inspect, path: process.env.DAFTAR_FLOOR_DB });
server.once('listening', () => {
  const stop = startDirector();
  server.once('close', () => {
    void stop();
  });
});
server.listen(
  Number(process.env.PORT || 3031),
  process.env.CODEX_PREVIEW_HOST ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Daftar · http://127.0.0.1:' + server.address().port),
);
