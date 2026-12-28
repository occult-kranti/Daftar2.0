// Use the real compiled Worker and disposable D1. No preview server, paid calls or external traffic.
import { chromium } from 'playwright-core';
import worker from '../../dist/web/server/index.js';
import { database } from '../director/d1-testkit.mjs';
import { verify } from './verify.mjs';
const env = {
  DB: database(),
  DAFTAR_QUEUE_KEY: 'mock-queue',
  DAFTAR_VAULT_KEY: 'cd'.repeat(32),
  DAFTAR_INBOX: 'boss@example.test',
  OPENAI_API_KEY: 'mock-key',
};
const origin = 'https://canvas.invalid';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
});
let id;
try {
  await verify(
    browser,
    origin,
    (actor) => {
      id = actor;
    },
    async (p) => {
      await p.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = new Headers({ origin });
        if (id) {
          headers.set('oai-authenticated-user-id', id);
          headers.set('oai-authenticated-user-email', id + '@example.test');
        }
        if (req.method() === 'POST')
          headers.set('content-type', 'application/json');
        const pending = [];
        const r = await worker.fetch(
          new Request(url, {
            method: req.method(),
            headers,
            body: req.postDataBuffer() || undefined,
          }),
          env,
          {
            waitUntil(p) {
              pending.push(p);
            },
          },
        );
        await Promise.all(pending);
        if (!r.ok) console.error(url.pathname, r.status);
        await route.fulfill({
          status: r.status,
          headers: Object.fromEntries(r.headers),
          body: Buffer.from(await r.arrayBuffer()),
        });
      });
    },
  );
} catch (e) {
  const p = browser.contexts().at(-1)?.pages().at(-1);
  if (p && process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + '/failed.jpg' });
  throw e;
} finally {
  await browser.close();
  env.DB.close();
}
