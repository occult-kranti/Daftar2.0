import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const {
  outputFiles: [{ contents }],
} = await build({
  entryPoints: [fileURLToPath(new URL('index.js', import.meta.url))],
  bundle: true,
  minify: true,
  write: false,
  format: 'esm',
});
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    res.end(contents);
  } else {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      '<!doctype html><script type="module">import {request} from "/bundle.js"; window.request=request</script>',
    );
  }
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext();
  const tabs = await Promise.all([ctx.newPage(), ctx.newPage(), ctx.newPage()]);
  const urls = [];
  ctx.on('request', (r) => urls.push(r.url()));
  await Promise.all(
    tabs.map((tab, i) =>
      tab.goto(origin + (i === 2 ? '/another/' : '/daftar/')),
    ),
  );
  const [a, b, c] = tabs;
  const caps = await a.evaluate(() => request('capabilities'));
  const submit = (page, employee) =>
    page.evaluate(async (employee) => {
      const { job } = await request('command', {
        action: 'draft',
        employee,
        family: 'writing',
        prompt: 'Prepare a launch checklist',
        idempotencyKey: crypto.randomUUID(),
      });
      return job.id;
    }, employee);
  const ids = await Promise.all([submit(a, 'donna'), submit(b, 'daisy')]);
  await a.reload();
  assert.equal((await c.evaluate(() => request('state'))).jobs.length, 0);
  const state = await a.evaluate(() => request('state'));
  assert.deepEqual(state.jobs.map((j) => j.id).sort(), ids.sort());
  await ctx.setOffline(true);
  const stats = await b.evaluate(async () => {
    const measured = [];
    const run = async (cmd) =>
      (
        await request('command', {
          ...cmd,
          idempotencyKey: crypto.randomUUID(),
        })
      ).job;
    for (let i = 0; i < 20; i++) {
      const draft = await run({
        action: 'draft',
        family: 'summary',
        employee: 'inez',
        prompt: 'What is uncertain?',
        source:
          'First run passed. The second run passed. Payment of $4 is pending. A repair is approved.',
      });
      const start = performance.now();
      const review = await run({
        action: 'approve',
        id: draft.id,
        expectedRevision: draft.revision,
      });
      const artifact = await request('artifact/' + review.id);
      if (!artifact.text.includes('pending')) throw Error('Missing caveat');
      measured.push(performance.now() - start);
    }
    return {
      count: (await request('state')).jobs.length,
      approvalAndFetchP95Ms: +measured.sort((x, y) => x - y)[18].toFixed(2),
    };
  });
  assert.equal(stats.count, 22);
  assert.ok(urls.every((url) => url.startsWith(origin + '/')));
  console.log(
    JSON.stringify({
      bytes: contents.length,
      gzip: gzipSync(contents).length,
      capability: caps.native,
      twoTabs: true,
      isolatedPaths: true,
      offline: true,
      ...stats,
    }),
  );
} finally {
  await browser.close();
  server.close();
}
