// Real browser smoke check with two independent pages and no external services.
// Run from the project root with node play/sync/browser.mjs.
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { attach } from './server.mjs';
import { seed } from './floor.js';

const {
  outputFiles: [{ contents }],
} = await build({
  entryPoints: [fileURLToPath(new URL('./client.js', import.meta.url))],
  bundle: true,
  minify: true,
  format: 'esm',
  write: false,
});
const page = `<!doctype html><script type="module">
import {connect} from '/bundle.js'
window.receipts=[]
window.sync=connect({
  onRole:a=>window.actor=a,
  onLayout:l=>{window.floor=l;window.receipts.push(l.tiles.length)},
  onComments:c=>window.notes=c,
  onPresence:p=>window.peers=p,
  onStatus:s=>window.state=s
})
</script>`;
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(contents);
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(page);
});
const wss = attach(server, { path: ':memory:' });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const a = await browser.newPage(),
    b = await browser.newPage();
  const errors = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(6000);
    p.on('pageerror', (err) => errors.push(err.message));
  }
  const start = performance.now();
  await Promise.all([a.goto(url), b.goto(url + '/?viewer=1')]);
  await a.waitForFunction(() => window.actor?.role === 'manager');
  await b.waitForFunction(() => window.actor?.role === 'viewer');
  const startup = performance.now() - start;
  assert.equal(await b.evaluate(() => sync.comment('unauthorized')), false);
  await b.evaluate(() => sync.cursor(88, 91));
  await a.waitForFunction(() => window.peers?.[0]?.x === 88);
  await a.evaluate(() => sync.comment('One paper slip'));
  await b.waitForFunction(() => window.notes?.[0]?.text === 'One paper slip');
  const blank = seed();
  const times = await a.evaluate(async (floor) => {
    const samples = [];
    for (let i = 0; i < 20; i++) {
      const count = window.receipts.length;
      const before = performance.now();
      floor.tiles.push({ x: i, y: 1, type: 'floor' });
      if (!sync.publish(floor)) throw Error('send failed');
      while (window.receipts.length === count) {
        if (performance.now() - before > 2000) throw Error('missing receipt');
        await new Promise((r) => setTimeout(r, 1));
      }
      samples.push(performance.now() - before);
    }
    return samples.sort((x, y) => x - y);
  }, blank);
  await b.waitForFunction(() => window.floor?.tiles.length === 20);
  assert.deepEqual(
    await a.evaluate(() => window.floor),
    await b.evaluate(() => window.floor),
  );
  for (const client of wss.clients) client.terminate();
  await b.waitForFunction(() => window.state === 'offline');
  await b.waitForFunction(
    () => window.state === 'online' && window.floor?.tiles.length === 20,
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      js: contents.length,
      gzip: gzipSync(contents).length,
      twoTabReadyMs: +startup.toFixed(2),
      ackSamples: times.length,
      ackP95Ms: +times[18].toFixed(2),
      peerLayout: 'equal',
      reconnected: true,
    }),
  );
} finally {
  await browser.close();
  for (const client of wss.clients) client.terminate();
  server.close();
}
