import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.on('pageerror', (e) => console.error(e.message));
p.setDefaultTimeout(10000);
const button = (n) =>
  p.getByRole('button', { name: n, exact: true }).first().click();
const shot = (name) =>
  p.screenshot({ path: '.sites-runtime/' + name + '.png' });
try {
  await mkdir('.sites-runtime', { recursive: true });
  const root = process.env.PAGES_DIR;
  const host = 'https://pages.example/Daftar2.0/';
  if (root) {
    await p.route('**/*', (route) => {
      const url = route.request().url();
      if (!url.startsWith(host)) return route.abort();
      const file = url.substring(host.length) || 'index.html';
      if (!/^[a-zA-Z0-9_.-]+$/.test(file)) return route.abort();
      return route.fulfill({ path: resolve(root, file) });
    });
  }
  await p.goto(root ? host : process.env.URL || 'http://127.0.0.1:3000');
  await p.getByText('Office team').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await shot('floor2');
  await button('Assign a task');
  await p.getByLabel('Deliverable', { exact: true }).selectOption('summary');
  await p
    .getByLabel('Source', { exact: true })
    .fill(
      'The launch team finished 12 checks on Friday. Two defects remain. The release date is not yet confirmed.',
    );
  await p
    .getByLabel('Assignment', { exact: true })
    .fill(
      'Give me one sentence for the release meeting. Keep the counts and explain what is uncertain.',
    );
  await shot('draft2');
  await button('Draft order');
  await button('Approve & run');
  await p.locator('.delivery').first().waitFor({ timeout: 125000 });
  console.log(await p.locator('.delivery').first().innerText());
  await p.locator('.delivery').first().scrollIntoViewIfNeeded();
  await shot('result2');
  await button('Verify artifact');
  await button('Accept work');
  await button('Release locally');
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    button('Download artifact'),
  ]);
  const data = JSON.parse(
    await (await import('node:fs/promises')).readFile(await file.path()),
  );
  assert.ok(data.text.length > 0);
  console.log('Verified', data.model, data.text.length);
} catch (e) {
  console.log(
    await p.locator('aside').innerText(),
    await p.locator('output').allTextContents(),
  );
  throw e;
} finally {
  await browser.close();
}
