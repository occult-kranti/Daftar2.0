// Exercise the actual public Worker with disposable browser profiles and an
// in-memory project. Static assets, auth decisions and CSP stay in the path.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../../dist/web/server/index.js';
import { database } from '../director/d1-testkit.mjs';
const origin = 'https://atlas.invalid',
  out = process.env.SHOTS;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
});
try {
  for (const width of [1440, 390, 320]) {
    const mobile = width < 600,
      db = database();
    const page = await browser.newPage({
      viewport: { width, height: mobile ? (width === 320 ? 619 : 844) : 900 },
      hasTouch: mobile,
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    const errors = [];
    let signedIn = false;
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
    page.setDefaultTimeout(6000);
    await page.route('**/*', async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (
        url.origin !== origin ||
        (url.pathname.startsWith('/api/') &&
          !/^\/api\/(director\/(home|pins|messages|board)|session|status|studio\/health)$/.test(
            url.pathname,
          ))
      ) {
        errors.push(url.pathname);
        return route.abort();
      }
      const headers = new Headers({ origin });
      if (signedIn) headers.set('oai-authenticated-user-id', 'isolated');
      if (req.method() === 'POST')
        headers.set('content-type', 'application/json');
      const r = await worker.fetch(
        new Request(url, {
          method: req.method(),
          body: req.postDataBuffer() || undefined,
          headers,
        }),
        { DB: db },
        { waitUntil() {} },
      );
      if (!r.ok) errors.push([url.pathname, r.status]);
      await route.fulfill({
        status: r.status,
        headers: Object.fromEntries(r.headers),
        body: Buffer.from(await r.arrayBuffer()),
      });
    });
    const snap = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(480);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      if (out)
        await page.screenshot({
          path: out + '/' + name + '-' + width + '.jpg',
          quality: 94,
        });
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    const click = async (name) =>
      mobile ? button(name).tap() : button(name).click();
    await page.goto(origin + '/?theme=atlas');
    assert.equal(
      await page.locator('img.floor').evaluate((i) => i.naturalWidth > 1500),
      true,
    );
    await snap('welcome');
    await page.getByRole('link', { name: /Try Engineer Atlas/ }).click();
    await page.locator('.bp-world[style]').waitFor();
    await snap('guest');
    if (mobile) {
      const world = page.locator('.bp-world');
      const start = await world.getAttribute('style');
      const startPlayer = await page
        .locator('.bp-player')
        .getAttribute('transform');
      await click('Rooms to the left');
      await page.waitForTimeout(300);
      assert.notEqual(await world.getAttribute('style'), start);
      assert.equal(
        await page.locator('.bp-player').getAttribute('transform'),
        startPlayer,
      );
      assert.equal(await button('Rooms to the left').isVisible(), false);
      await click('Rooms to the right');
      await page.waitForTimeout(280);
    }
    await click('Blueprint');
    await page.locator('.bp-root.is-blueprint').waitFor();
    await page.reload();
    await page.locator('.bp-root.is-blueprint').waitFor();
    await snap('blueprint');
    await click('Interior');
    await page.locator('.bp-interior').waitFor();
    await page.locator('.bp-staff[data-person="donna"]').click();
    await click('Close inspector');
    await click('Fit whole office · F');
    await page.waitForTimeout(300);
    await page.locator('.bp-staff[data-person="daisy"]').click();
    await page.locator('.at-detail').getByText('Assign task').click();
    await page.locator('.ds-person .at-face').first().waitFor();
    assert.ok(
      await page
        .locator('.ds-person .at-face')
        .evaluateAll((items) =>
          items.every((i) => i.clientWidth === i.clientHeight),
        ),
    );
    await page.keyboard.press('Escape');
    signedIn = true;
    await page.goto(origin + '/?theme=atlas');
    await button('Account and connections').waitFor();
    await snap('office');
    await click('Talk to Donna');
    await page.locator('.dd-room[open]').waitFor();
    await click('Campus');
    await page.locator('dialog.campus[open] .cp-portrait').first().waitFor();
    await snap('campus');
    await click('Close campus');
    await click('Return to office');
    await page.locator('.bp-root').focus();
    const before = await page.locator('.bp-player').getAttribute('transform');
    await page.keyboard.press('ArrowRight', { delay: 100 });
    assert.notEqual(
      await page.locator('.bp-player').getAttribute('transform'),
      before,
    );
    assert.deepEqual(errors, []);
    console.log(
      width,
      'PASS — welcome, art, layers, controls, crew, campus, keyboard',
    );
    await page.close();
    db.close();
  }
} finally {
  await browser.close();
}
