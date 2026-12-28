// Local-only UI test. All identities and API configuration here are synthetic.
import worker from '../../dist/web/server/index.js';
import { database } from './d1-testkit.mjs';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
const env = {
  DB: database(),
  DAFTAR_QUEUE_KEY: 'mock-queue',
  DAFTAR_VAULT_KEY: 'cd'.repeat(32),
  DAFTAR_INBOX: 'boss@example.test',
  OPENAI_API_KEY: 'mock-key',
};
let name = '';
const server = createServer(async (req, res) => {
  try {
    const body = [];
    for await (const x of req) body.push(x);
    const headers = new Headers(req.headers);
    if (name) {
      headers.set('oai-authenticated-user-id', name);
      headers.set('oai-authenticated-user-email', name + '@example.test');
    }
    const r = await worker.fetch(
      new Request('http://' + req.headers.host + req.url, {
        method: req.method,
        headers,
        body: body.length ? Buffer.concat(body) : undefined,
      }),
      env,
      { waitUntil() {} },
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(e.message);
    res.writeHead(500);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  if (process.env.ATLAS)
    await (
      await import('../atlas/verify.mjs')
    ).verify(browser, origin, (n) => {
      name = n;
    });
  else
    for (const [n, path, width, height] of [
      ['', '/', 1280, 800],
      ['', '/guest', 1180, 820],
      ['boss', '/', 1270, 820],
      ['bob', '/', 390, 845],
    ]) {
      name = n;
      const p = await browser.newPage({ viewport: { width, height } }),
        failures = [];
      p.setDefaultTimeout(11000);
      p.on('pageerror', (e) => {
        failures.push(e.message);
        console.log(e.message.slice(0, 220));
      });
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 180));
      });
      p.on('response', (r) => {
        if (r.status() >= 400) console.log(r.status(), r.url().slice(0, 100));
      });
      await p.goto(origin + path + '?theme=classic');
      const tag = n || path.slice(1) || 'welcome';
      if (tag === 'welcome')
        await p
          .getByRole('link', { name: 'Sign in with ChatGPT' })
          .first()
          .waitFor();
      else {
        if (name) {
          await p.getByRole('button', { name: 'Talk to Donna' }).click();
          await p.getByRole('button', { name: 'Account', exact: true }).click();
          await p
            .getByText(/Daily limit|Daily paid|daily calls/i)
            .first()
            .waitFor();
        } else await p.getByText('Start a panel').first().waitFor();
      }
      await p.waitForTimeout(500);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.equal(overflow, 0);
      console.log(tag, 'errors', failures.length, 'overflow', overflow);
      if (process.env.SHOTS)
        await p.screenshot({ path: process.env.SHOTS + '/' + tag + '.jpg' });
      assert.equal(failures.length, 0);
      await p.close();
    }
} finally {
  await browser.close();
  server.close();
  env.DB.close();
}
